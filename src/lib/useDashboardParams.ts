import { startTransition, useOptimistic } from 'react'
import { useSearchParams } from 'react-router-dom'

// Router updates are transitions. Reflect edits in the controls immediately so
// that fast typing and inserting text in the middle preserve the caret.
export function useDashboardParams() {
  const [params, navigate] = useSearchParams()
  const [current, update] = useOptimistic(params)

  function setParams(next: URLSearchParams, options = { replace: true }) {
    startTransition(() => {
      update(next)
      navigate(next, options)
    })
  }

  return [current, setParams] as const
}
