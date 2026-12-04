import { computed, onServerPrefetch } from 'vue'
import { useHead, useRequestEvent } from '#imports'
import { setResponseStatus } from 'h3'
import { contentResponseState } from '~/utils/content-response'

export function useContentResponse(data, pending, error, request) {
  const event = useRequestEvent()
  const state = computed(() => contentResponseState(pending.value, data.value, error.value))
  if (event) {
    onServerPrefetch(async () => {
      await request
      setResponseStatus(event, state.value.status)
    })
  }
  useHead({ meta: [{ name: 'robots', content: () => state.value.robots }] })
}
