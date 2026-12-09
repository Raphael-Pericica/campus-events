//a tiny router using the part of the url after # (like /#/events/3)
//means the browser back button, refresh and links all work without adding
//react-router, and the backend doesnt need to know about the pages at all
import { useEffect, useState } from 'react'

function currentPath() {
  return window.location.hash.replace(/^#/, '') || '/'
}

export function navigate(path) {
  if (currentPath() === path) return
  window.location.hash = path
}

//the current path, updates when the hash changes
export function usePath() {
  const [path, setPath] = useState(currentPath)
  useEffect(() => {
    const onChange = () => {
      setPath(currentPath())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

//matches '/events/:id' against '/events/3' and gives { id: '3' }, or null
export function match(pattern, path) {
  const a = pattern.split('/').filter(Boolean)
  const b = path.split('?')[0].split('/').filter(Boolean)
  if (a.length !== b.length) return null
  const params = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i])
    else if (a[i] !== b[i]) return null
  }
  return params
}