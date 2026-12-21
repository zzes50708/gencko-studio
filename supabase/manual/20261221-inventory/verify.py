"""本機隔離驗收，不接受既有資料庫或連線字串。"""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import time

root = Path(__file__).resolve().parent
migrations = root.parents[1] / 'migrations'
image = 'public.ecr.aws/supabase/postgres@sha256:284152f16ba3f38a86092f53e7b9b7a42a32d01ef9f1f23d430413a1af3b22a5'
host = 'npipe:////./pipe/dockerDesktopLinuxEngine' if os.name == 'nt' else 'unix:///var/run/docker.sock'
name = 'inventory-rehearsal-' + secrets.token_hex(8)
checks = []


def require(ok, label):
    if not ok:
        raise RuntimeError(label)
    checks.append(label)


def docker(*args, data='', error=None):
    p = subprocess.run(['docker', '--host', host, *args], input=data.encode(),
                       capture_output=True, timeout=60)
    if error:
        require(p.returncode == 3 and re.findall(rb'ERROR:  ([0-9A-Z]{5}):', p.stderr) == [error.encode()],
                'expected ' + error)
    elif p.returncode:
        raise RuntimeError(p.stderr.decode(errors='replace')[:400])
    return p.stdout.decode().strip()


def sql(statement, user='postgres', error=None):
    return docker('exec', '-i', name, 'psql', '-XqAt', '-h', '/tmp', '-U', user,
                  '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose',
                  '-f', '-', data=statement, error=error)


def read(file):
    return (root / file).read_text(encoding='utf8')


def setup():
    sql(read('fixture.sql'))
    for prefix, func in [('20261016090635', 'auction_require_admin'),
                         ('20261111100210', 'shop_collection_access')]:
        source = next(migrations.glob(prefix + '_*.sql')).read_text(encoding='utf8')
        start = source.index('create function private.' + func + '()')
        sql(source[start:source.index('$$;', start) + 3])
        sql(f'revoke all on function private.{func}() from public,anon,authenticated;'
            f'grant execute on function private.{func}() to authenticated;')
    sql(read('../../migrations/20261201100411_public_featured_animal_price_and_gallery.sql'))
    sql('grant select on public.site_public_animals to anon,authenticated;')
    sql(read('../../migrations/20261201100927_animals_admin_access.sql'))


def state():
    return sql('begin read only;\n' + read('inspect.sql') + '\nrollback;').split('|')[0]


def snapshot():
    return sql("""select md5(string_agg(to_jsonb(t)::text,',' order by id)) from public.animals t;
    select md5(string_agg(to_jsonb(t)::text,',' order by id)) from public.inventory t;
    select md5(string_agg(oid::text||relacl::text,',' order by oid)) from pg_class
    where relnamespace='public'::regnamespace;""")


def roles(fixed):
    for n in range(4):
        role = 'authenticated' if n else 'anon'
        admin = n == 3
        allowed = admin or not fixed
        claims = json.dumps(dict(sub='00000000-0000-0000-0000-00000000000' + str(n), auction_admin=True))
        prefix = f"""begin; set local role {role}; set local request.jwt.claims='{claims}';
        select session_user='visitor' and current_user='{role}' and not exists(
          select from pg_roles where rolname in (session_user,current_user) and (rolsuper or rolbypassrls));
        """
        rows = sql(prefix + """
          select count(*) from inventory;
          select count(cost_price) from view_incoming;
          select count(sold_price) from view_sold;
          select count(*) from view_listed where status in ('ForSale','Reserved')
            and listing_price is not null and note='fixture';
          select count(*) from site_public_animals where status in ('Auction','SelfKeep')
            and listing_price is not null;
          select count(*) from site_public_animals where
            (id='T3' and listing_price=203 and note='fixture') or (id='T7' and listing_price=207)
            or (id='T8' and listing_price is null) or (id='T9' and listing_price=999);
          rollback;""", 'visitor').splitlines()
        require(rows == ['t'] + (['7','2','1'] if allowed else ['0']*3)
                + ['2','0' if fixed else '2','4'], f'read {role} {n}')
        for table in ['inventory','view_incoming','view_sold','view_listed']:
            for op in [f"insert into {table}(id) values('new')",
                       f"update {table} set morph='changed'", f"delete from {table}"]:
                count = sql(prefix + f'with w as ({op} returning id) select count(*) from w; rollback;',
                            'visitor', None if allowed else '42501')
                if allowed:
                    require(int(count.splitlines()[-1]) > 0, 'nonzero ' + table)
        result = sql(prefix + 'truncate inventory; select count(*) from inventory; rollback;',
                     'visitor', None if allowed else '42501')
        if allowed:
            require(result.splitlines() == ['t', '0'], 'truncate confirmed')
        else:
            sql(prefix + "update inventory set morph='unused' where false; rollback;",
                'visitor', '42501')


def run():
    lines = read('SHA256SUMS').splitlines()
    require([x.split()[1] for x in lines] == ['atomic-apply.sql', 'atomic-rollback.sql'], 'manifest')
    for line in lines:
        expected, file = line.split()
        require(hashlib.sha256((root/file).read_bytes()).hexdigest() == expected, file)
    up, down = read('atomic-apply.sql'), read('atomic-rollback.sql')
    require(state() == 'STOP', 'missing baseline')
    setup()
    # 在合成資料逐列比對兩種篩選，包含 NULL，並確認公開結果集完全一致。
    require(sql("""select bool_and((status in ('ForSale','Reserved')) is not distinct from
        (status='ForSale' or status='Reserved')) from inventory;
        select array_agg(id order by id)=array['T3','T4'] from view_listed;
        select polpermissive and polcmd='*' and polroles=array[0::oid]
          and pg_get_expr(polqual,polrelid)='true' and pg_get_expr(polwithcheck,polrelid)='true'
          from pg_policy where polrelid='public.inventory'::regclass;""").splitlines()
            == ['t','t','t'], 'exact legacy policy and equivalent status filters')
    before = snapshot()
    require(state() == 'BASELINE', 'baseline')
    sql('grant select(listing_price) on animals to anon;')
    require(state() == 'STOP', 'raw column grant drift')
    sql('revoke select(listing_price) on animals from anon;')
    sql('create view extra_inventory_consumer as select id from inventory;')
    require(state() == 'STOP', 'additional dependent view')
    sql('drop view extra_inventory_consumer;')
    roles(False)
    # 等價寫法仍須停止，不能用語意近似自動放行未核對的定義。
    for change, label in [
        ("drop policy fixture_legacy_all on inventory; create policy fixture_legacy_all on inventory using(true);",
         'implicit check drift'),
        ("create or replace view view_listed as select id,morph,species,listing_price,status,image_url,is_hot,note "
         "from inventory where status in ('ForSale','Reserved');", 'alternate predicate drift'),
        ("alter policy fixture_legacy_all on inventory with check(false);", 'write policy drift'),
        ("create or replace view view_listed as select id,morph,species,listing_price,status,image_url,is_hot,note "
         "from inventory where status='ForSale' or status='Reserved' or status='SelfKeep';",
         'unexpected public status')
    ]:
        result = sql('begin; ' + change + '\n' + read('inspect.sql') + '\nrollback;')
        require(result.split('|')[0] == 'STOP' and state() == 'BASELINE', label)
    for cycle in range(2):
        for script, start, end in [(up,'BASELINE','APPLIED'), (down,'APPLIED','BASELINE')]:
            require(state() == start, 'preflight ' + start)
            sql(script.replace('commit;', 'select 1/0;\ncommit;'), error='22012')
            require(state() == start and snapshot() == before, 'late failure')
            sql(script)
            require(state() == end, end)
            sql(script, error='P0001' if end == 'APPLIED' else '42883')
            require(state() == end, 'repeat blocked')
            if end == 'APPLIED':
                sql('alter view view_sold reset (security_invoker);')
                require(state() == 'STOP', 'partial read protection')
                sql('alter view view_sold set (security_invoker=true);')
                sql('alter table inventory disable trigger legacy_inventory_write_guard;')
                require(state() == 'STOP', 'disabled trigger')
                sql('alter table inventory enable trigger legacy_inventory_write_guard;')
            else:
                sql('alter view view_listed set (security_invoker=true);')
                require(state() == 'STOP', 'view drift')
                sql('alter view view_listed reset (security_invoker);')
            roles(end == 'APPLIED')
            require(state() == end and snapshot() == before, 'data and ACL unchanged')


if __name__ == '__main__':
    command = """set -eu
    initdb --no-instructions --locale=C --encoding=UTF8 -U postgres -A trust -D /tmp/db >/dev/null
    exec postgres -D /tmp/db -h '' -k /tmp -c log_statement=none -c logging_collector=off
    """
    docker('run','-d','--rm','--pull=never','--network=none','--log-driver=none',
           '--read-only','--user=postgres','--cap-drop=ALL','--security-opt=no-new-privileges',
           '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=512m,mode=1777','--name',name,
           '--entrypoint','/bin/bash',image,'-c',command)
    try:
        docker('exec',name,'/bin/bash','-c',
               'for i in {1..100}; do pg_isready -h /tmp -U postgres && exit 0; sleep .2; done; exit 1')
        require(docker('inspect','--format','{{.HostConfig.NetworkMode}}|{{.HostConfig.LogConfig.Type}}',
                       name) == 'none|none', 'isolation')
        version = sql('show server_version_num;')
        run()
    finally:
        docker('stop','--timeout','5',name)
        for _ in range(50):
            if not docker('ps','-a','--filter','name=^/'+name+'$','--format','{{.ID}}'):
                break
            time.sleep(.1)
        else:
            raise RuntimeError('container cleanup')
    print(json.dumps(dict(version=version, passed=len(checks), checks=checks, released=True)))
