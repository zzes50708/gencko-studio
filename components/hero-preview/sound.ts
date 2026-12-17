export function useSound(active: Ref<boolean>, index: Ref<number>) {
  const enabled = ref(false)
  const failed = ref(false)
  let context: AudioContext | undefined
  let master: GainNode
  let pan: StereoPannerNode
  const notes = [220, 330, 293.66, 440, 369.99, 246.94]

  function cue(short = false) {
    const ctx = context
    if (!ctx || !enabled.value || !active.value) return
    const t = ctx.currentTime
    const envelope = ctx.createGain()
    const tone = ctx.createOscillator()
    tone.frequency.value = notes[index.value] * (short ? 2 : 1)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(short ? 0.06 : 0.14, t + 0.027)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + (short ? 0.24 : 1.15))
    tone.connect(envelope).connect(pan)
    tone.onended = () => {
      tone.disconnect()
      envelope.disconnect()
    }
    tone.start()
    tone.stop(t + (short ? 0.26 : 1.2))
  }
  function sync() {
    const ctx = context
    if (!ctx) return
    if (!active.value || !enabled.value) {
      void ctx.suspend().catch(() => {})
      return
    }
    void ctx.resume().catch(() => {
      if (context === ctx) {
        failed.value = true
        enabled.value = false
      }
    })
    master.gain.setTargetAtTime(0.28, ctx.currentTime, 0.08)
  }
  function toggle() {
    try {
      if (!context) {
        const ctx = (context = new AudioContext())
        master = ctx.createGain()
        master.gain.value = 0
        master.connect(ctx.destination)
        pan = ctx.createStereoPanner()
        pan.connect(master)
        // 左右聲道微小音差產生緩慢起伏，不需循環音檔。
        for (const side of [-1, 1]) {
          const voice = ctx.createOscillator()
          const volume = ctx.createGain()
          const space = ctx.createStereoPanner()
          space.pan.value = side * 0.62
          volume.gain.value = 0.035
          voice.frequency.value = 110 + side * 0.12
          voice.connect(volume).connect(space).connect(master)
          voice.start()
        }
      }
      failed.value = false
      enabled.value = !enabled.value
      sync()
      cue()
    } catch {
      failed.value = true
      enabled.value = false
      void context?.close()
      context = undefined
    }
  }
  watch(active, sync)
  watch(index, (next, prev) => {
    if (context) pan.pan.setTargetAtTime(Math.sign(next - prev) * 0.45, context.currentTime, 0.09)
    cue()
  })
  onBeforeUnmount(() => {
    void context?.close()
    context = undefined
  })
  return { enabled, failed, toggle, cue }
}
