import { onBeforeUnmount, onMounted, ref } from 'vue'

/** True while the screen is a phone's width. */
export function usePhone() {
  const phone = ref(false)
  const mq = window.matchMedia('(max-width: 760px)')
  const onMq = () => {
    phone.value = mq.matches
  }
  onMq()
  onMounted(() => {
    mq.addEventListener('change', onMq)
  })
  onBeforeUnmount(() => {
    mq.removeEventListener('change', onMq)
  })
  return { phone }
}
