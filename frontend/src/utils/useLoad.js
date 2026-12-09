//loads data from the backend for a page and keeps track of loading + errors
//  const { data, error, loading, reload } = useLoad(() => getEvent(id), [id])
//reload() fetches again (after registering, cancelling etc.)
import { useCallback, useEffect, useState } from 'react'

export function useLoad(loader, deps) {
  const [state, setState] = useState({ data: undefined, error: '', loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let alive = true //ignore the answer if the page changed before it arrived
    loader().then(
      (data) => alive && setState({ data, error: '', loading: false }),
      (err) => alive && setState({ data: undefined, error: err.message, loading: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const setData = useCallback((data) => setState((s) => ({ ...s, data })), [])

  return { ...state, reload, setData }
}