<script setup>
import HomeDnaMark from './HomeDnaMark.vue'
defineProps({ hasActiveAuction: Boolean })
</script>

<template>
  <header class="studio-cover" aria-labelledby="home-hero-title">
    <div class="studio-intro">
      <div class="studio-byline">
        <HomeDnaMark />
        Gencko Studio
        <span>台灣守宮選育</span>
      </div>
      <h1 id="home-hero-title">
        專業守宮選育工作室，
        <br />
        嚴選穩定血系。
      </h1>
      <p>認識豹紋守宮與肥尾守宮的品系差異，依照飼養環境與照護需求挑選個體。</p>
      <div class="studio-actions" aria-label="首頁主要入口">
        <NuxtLink no-prefetch to="/shop/all" class="btn-app btn-app--primary btn-app--md">
          瀏覽在售守宮
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M4 12h15m-6-6 6 6-6 6" />
          </svg>
        </NuxtLink>
        <NuxtLink
          no-prefetch
          :to="hasActiveAuction ? '/auction' : '/start-here'"
          class="btn-app btn-app--secondary btn-app--md"
        >
          {{ hasActiveAuction ? '查看本期競標' : '第一次養守宮' }}
        </NuxtLink>
      </div>
    </div>
    <div class="fan" aria-label="守宮選育相簿">
      <NuxtLink
        no-prefetch
        class="print left"
        :to="{ path: '/shop/all', query: { sp: '豹紋守宮' } }"
        aria-label="選購豹紋守宮"
      >
        <img src="/images/guide/leopard-gecko.webp" alt="豹紋守宮" width="1200" height="1200" />
      </NuxtLink>
      <NuxtLink
        no-prefetch
        class="print right"
        :to="{ path: '/shop/all', query: { sp: '肥尾守宮' } }"
        aria-label="選購肥尾守宮"
      >
        <img src="/images/guide/fat-tailed-gecko.webp" alt="肥尾守宮" width="1200" height="1200" />
      </NuxtLink>
      <NuxtLink
        no-prefetch
        class="print center home-hero__visual"
        to="/shop"
        aria-label="瀏覽 Gencko 現有守宮個體"
      >
        <img
          class="home-hero__print"
          src="/images/home-gecko.webp"
          width="940"
          height="940"
          alt="橘色豹紋守宮"
          fetchpriority="high"
        />
        <span>
          豹紋守宮
          <i lang="la">Eublepharis macularius</i>
        </span>
      </NuxtLink>
    </div>
    <nav class="studio-links" aria-label="快速導覽">
      <NuxtLink no-prefetch to="/start-here" class="studio-link ui-press">
        <div class="studio-body">
          <svg
            class="studio-symbol"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linejoin="round"
            stroke-linecap="round"
          >
            <path d="M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20" />
          </svg>
          <div class="studio-title">新手必看</div>
        </div>
        <div class="studio-hint">比較物種與準備用品</div>
      </NuxtLink>
      <NuxtLink no-prefetch to="/auction" class="studio-link ui-press">
        <div v-if="hasActiveAuction" class="auction-live">LIVE</div>
        <div class="studio-body">
          <svg
            class="studio-symbol"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linejoin="round"
            stroke-linecap="round"
          >
            <path d="M4 20H15M6 11L14 3L19 8L11 16ZM13 10L22 19M5 10L12 17M13 2L20 9" />
          </svg>
          <div class="studio-title">線上競標</div>
        </div>
        <div class="studio-hint">查看場次與即時出價</div>
      </NuxtLink>
      <NuxtLink no-prefetch to="/calculator" class="studio-link ui-press">
        <div class="studio-body">
          <svg
            class="studio-symbol"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linejoin="round"
            stroke-linecap="round"
          >
            <path d="M4 3C4 13 20 11 20 21M20 3C20 13 4 11 4 21M6 6H18M6 18H18M9 9H15M9 15H15" />
          </svg>
          <div class="studio-title">基因計算</div>
        </div>
        <div class="studio-hint">預測配對基因組合</div>
      </NuxtLink>
      <NuxtLink no-prefetch to="/hospital" class="studio-link ui-press">
        <div class="studio-body">
          <svg
            class="studio-symbol"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linejoin="round"
            stroke-linecap="round"
          >
            <path d="M19 10C19 15 12 22 12 22S5 15 5 10A7 7 0 1 1 19 10ZM9 10H15M12 7V13" />
          </svg>
          <div class="studio-title">特寵醫院</div>
        </div>
        <div class="studio-hint">查找附近的收診院所</div>
      </NuxtLink>
    </nav>
  </header>
</template>
<style scoped>
.studio-links {
  grid-column: 1/-1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 22px var(--site-content-gutter);
  border-block: 1px solid var(--bd);
}
.studio-link {
  display: grid;
  position: relative;
  align-content: center;
  gap: 3px;
  padding-left: clamp(12px, 3vw, 58px);
  text-decoration: none;
  color: inherit;
}
.studio-link + .studio-link {
  border-left: 1px solid var(--bd);
}
.studio-body {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 1.22rem;
  font-weight: 700;
}
.studio-symbol {
  width: 26px;
  height: 26px;
  color: var(--lens-ink);
}
.studio-hint {
  margin-left: 40px;
  color: var(--txt-muted);
  font-size: 0.92rem;
}
.auction-live {
  position: absolute;
  right: 6%;
  top: 0;
  color: var(--lens-ink);
  font-weight: 800;
  font-size: 12px;
}
.studio-cover a:focus-visible {
  outline: 3px solid var(--pri);
  outline-offset: -3px;
}
@media (max-width: 1000px) {
  .studio-links {
    grid-template-columns: repeat(2, 1fr);
    row-gap: 16px;
  }
  .studio-link:nth-child(odd) {
    border: 0;
    padding-left: 0;
  }
}
@media (max-width: 767px) {
  .studio-links {
    padding-block: 14px;
    row-gap: 14px;
  }
  .studio-body {
    font-size: 1rem;
    gap: 7px;
  }
  .studio-symbol {
    width: 21px;
    height: 21px;
  }
  .studio-hint {
    margin: 0;
    font-size: 0.8rem;
  }
  .studio-link {
    min-height: 48px;
  }
  .auction-live {
    font-size: 0.65rem;
  }
}

.studio-byline,
.studio-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
}
.studio-byline {
  font-size: 1.15rem;
  font-weight: 700;
}
.studio-byline span {
  font-size: 0.9rem;
  font-weight: 500;
}
.studio-byline svg {
  width: 20px;
  color: var(--pri);
}
#main-content .studio-intro h1 {
  color: inherit;
  font-size: clamp(30px, 4vw, 86px) !important;
  letter-spacing: -0.045em !important;
  line-height: 1.22 !important;
  margin: 18px 0 !important;
}
.studio-intro p {
  max-width: 24em;
  font-size: clamp(1rem, 1.25vw, 1.35rem);
  line-height: 1.7;
  text-wrap: balance;
  margin: 0 0 24px;
}

.studio-cover {
  display: grid;
  grid-template-columns: 46% 54%;
  align-items: center;
  padding-top: clamp(20px, 2vw, 36px);
}
.studio-intro {
  padding-block: 24px;
}
.studio-intro p {
  color: var(--txt-muted);
}
.studio-links {
  padding-inline: 0;
  margin-top: 22px;
}
.fan {
  min-width: 0;
  position: relative;
  aspect-ratio: 1.72;
  isolation: isolate;
}
#main-content .fan .print {
  position: absolute;
  display: block;
  top: 11%;
  width: 42%;
  padding: 1.1%;
  border-radius: 7%;
  background: var(--card-bg-solid);
  box-shadow:
    0 2px 6px #35425a10,
    0 15px 38px -9px #38456038;
  color: var(--txt);
  text-decoration: none;
  margin: 0;
  transform-origin: center 80%;
  transform: translateX(var(--offset, 0%)) rotate(var(--turn, 0deg));
}
#main-content .fan .print img {
  width: 100%;
  display: block;
  aspect-ratio: 1;
  height: auto;
  border-radius: 5%;
  padding: 0;
  box-shadow: none;
  border: none;
  object-fit: cover;
}
#main-content .fan .center {
  top: 3%;
  left: 28%;
  width: 44%;
  z-index: 2;
}
.fan .left {
  left: 12%;
  --turn: -13deg;
}
.fan .right {
  right: 12%;
  --turn: 13deg;
}
.print span {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 4% 3% 2%;
  font: 700 clamp(0.78rem, 1.08vw, 1.35rem)/1.3 var(--font-body-zh);
}
.print i {
  font:
    italic clamp(0.75rem, 1vw, 1.25rem) Georgia,
    serif;
  color: var(--txt-muted);
}
@media (prefers-reduced-motion: no-preference) {
  .studio-intro {
    animation: headline var(--motion-duration-scene) var(--motion-ease-out);
  }
  .fan .print {
    animation: deal var(--motion-duration-scene) var(--motion-ease-out);
    transition:
      transform var(--ui-settle) var(--ui-spring),
      scale var(--ui-settle) var(--ui-spring),
      translate var(--ui-settle) var(--ui-spring);
  }
  .fan .print:active {
    scale: 0.96;
  }
  .studio-link svg {
    transition: transform var(--ui-settle) var(--ui-spring);
  }
  @media (min-width: 768px) and (hover: hover) and (pointer: fine) {
    .studio-link:hover svg {
      transform: translateY(-3px) rotate(-8deg) scale(1.15);
    }
    .fan .print:is(:hover, :focus-visible) {
      translate: 0 -8px;
      scale: 1.045;
    }
    .fan .left:is(:hover, :focus-visible) {
      --offset: -12%;
      --turn: -16deg;
    }
    .fan .right:is(:hover, :focus-visible) {
      --offset: 12%;
      --turn: 16deg;
    }
    .fan:has(.center:hover) .left {
      --offset: -9%;
    }
    .fan:has(.center:hover) .right {
      --offset: 9%;
    }
  }
}
@keyframes deal {
  from {
    opacity: 0.45;
    transform: translateY(14px) rotate(0deg) scale(0.94);
  }
}
@keyframes headline {
  from {
    opacity: 0.5;
    transform: translateY(12px);
  }
}
@media (max-width: 1050px) {
  .print i {
    display: none;
  }
  .print span {
    justify-content: center;
  }
}
@media (max-width: 767px) {
  .studio-cover {
    grid-template-columns: 1fr;
    padding-top: 12px;
  }
  .fan {
    grid-row: 1;
    width: min(100%, 470px);
    justify-self: center;
  }
  .studio-intro {
    text-align: center;
    padding: 14px 0 0;
  }
  .studio-byline,
  .studio-actions {
    justify-content: center;
    gap: 8px;
  }
  .studio-byline svg {
    width: 13px;
  }
  #main-content .studio-intro h1 {
    font-size: clamp(26px, 8.1vw, 42px) !important;
    margin: 10px 0 !important;
  }
  .studio-intro p {
    margin: 0 auto 16px;
    font-size: 0.94rem;
  }
  .studio-actions .btn-app {
    padding-inline: 10px;
    font-size: 0.86rem;
  }
  .studio-links {
    margin-top: 18px;
  }
}
</style>
