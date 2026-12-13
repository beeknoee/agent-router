import { useEffect } from 'preact/hooks'

function tipTarget(target: EventTarget | null): Element | null {
  return target instanceof Element
    ? target.closest('[data-tip], [data-tip-warn]')
    : null
}

export function TooltipLayer() {
  useEffect(() => {
    const tip = document.createElement('div')
    tip.className = 'cr-tip'
    tip.setAttribute('role', 'tooltip')
    document.body.appendChild(tip)

    let hovered: Element | null = null
    let focused: Element | null = null

    function show(target: Element | null): void {
      const openModal = document.querySelector('.modal-backdrop')
      if (openModal && target && !target.closest('.modal-backdrop')) {
        tip.classList.remove('show')
        return
      }
      const main = target?.getAttribute('data-tip') ?? ''
      const warning = target?.getAttribute('data-tip-warn') ?? ''
      if (!target || !target.isConnected || (!main && !warning)) {
        tip.classList.remove('show')
        return
      }

      tip.textContent = ''
      if (main) {
        const mainDiv = document.createElement('div')
        const tone = target.getAttribute('data-tip-last-tone')
        if (tone === 'warn' || tone === 'crit') {
          const start = main.lastIndexOf('\n') + 1
          const line = document.createElement('span')
          line.className = `cr-tip-line-${tone}`
          line.textContent = main.slice(start)
          mainDiv.append(main.slice(0, start), line)
        } else {
          mainDiv.textContent = main
        }
        tip.appendChild(mainDiv)
      }
      if (warning) {
        const warnDiv = document.createElement('div')
        warnDiv.className = 'cr-tip-warn'
        warnDiv.textContent = warning
        tip.appendChild(warnDiv)
      }

      tip.classList.add('show')
      const pad = 8
      const rect = target.getBoundingClientRect()
      const tw = tip.offsetWidth
      const th = tip.offsetHeight
      let left = rect.left + (rect.width - tw) / 2
      if (left < pad) left = pad
      if (left + tw > window.innerWidth - pad) {
        left = Math.max(pad, window.innerWidth - pad - tw)
      }
      let top = rect.top - th - 6
      if (top < pad) top = rect.bottom + 6
      if (top + th > window.innerHeight - pad) {
        top = Math.max(pad, window.innerHeight - pad - th)
      }
      tip.style.left = `${Math.round(left)}px`
      tip.style.top = `${Math.round(top)}px`
    }

    function onMouseOver(e: MouseEvent): void {
      hovered = tipTarget(e.target)
      show(hovered ?? focused)
    }

    function onMouseOut(e: MouseEvent): void {
      const next = tipTarget(e.relatedTarget)
      if (next === hovered) return
      hovered = next
      show(hovered ?? focused)
    }

    function onFocusIn(e: FocusEvent): void {
      const target = tipTarget(e.target)
      focused = target && target.matches(':focus-visible') ? target : null
      show(focused ?? hovered)
    }

    function onFocusOut(e: FocusEvent): void {
      focused = tipTarget(e.relatedTarget)
      show(focused ?? hovered)
    }

    function dismiss(): void {
      hovered = null
      focused = null
      tip.classList.remove('show')
    }

    const observer = new MutationObserver(() => {
      const active = hovered ?? focused
      if (!active) return
      const openModal = document.querySelector('.modal-backdrop')
      if (!active.isConnected || (openModal && !active.closest('.modal-backdrop'))) {
        dismiss()
      } else if (tip.classList.contains('show')) {
        show(active)
      }
    })
    const rootEl = document.getElementById('root')
    if (rootEl) {
      observer.observe(rootEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-tip', 'data-tip-warn', 'data-tip-last-tone'],
      })
    }

    document.addEventListener('mouseover', onMouseOver)
    document.addEventListener('mouseout', onMouseOut)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('mousedown', dismiss)
    document.addEventListener('click', dismiss)
    window.addEventListener('scroll', dismiss, true)

    return () => {
      observer.disconnect()
      document.removeEventListener('mouseover', onMouseOver)
      document.removeEventListener('mouseout', onMouseOut)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('mousedown', dismiss)
      document.removeEventListener('click', dismiss)
      window.removeEventListener('scroll', dismiss, true)
      tip.remove()
    }
  }, [])

  return null
}
