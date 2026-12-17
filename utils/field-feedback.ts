// Only call on a rejected submission, never from live validation.
export function signalInvalidField(field: HTMLInputElement | null) {
  if (!field || field.disabled || field.readOnly) return
  field.focus({ preventScroll: true })
  const target = field.closest<HTMLElement>('.ui-field-group') ?? field
  target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !target.animate) return
  const duration = parseFloat(getComputedStyle(target).getPropertyValue('--motion-duration-ui'))
  if (!duration) return
  target.getAnimations().find(animation => animation.id === 'ui-field-error')?.cancel()
  target.animate(
    { translate: ['0px', '3px', '-2px', '0px'] },
    { id: 'ui-field-error', duration, easing: 'ease-out' }
  )
}
