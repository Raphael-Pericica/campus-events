//"12 spots left", "Full, waitlist open", "Cancelled" etc.
export function availability(event) {
    if (event.status === 'cancelled') return { text: 'Cancelled', tone: 'bad' }
    if (event.isPast) return { text: 'Finished', tone: 'muted' }
    if (event.hasStarted) return { text: 'On now', tone: 'good' }
    if (!event.signupOpen) return { text: 'Sign-ups closed', tone: 'muted' }
    if (event.capacity == null) return { text: 'Open to all', tone: 'good' }
    if (event.spotsLeft === 0) return { text: 'Full, join the waitlist', tone: 'warn' }
    if (event.spotsLeft <= 5) return { text: `Only ${event.spotsLeft} left`, tone: 'warn' }
    return { text: `${event.spotsLeft} spots left`, tone: 'good' }
  }