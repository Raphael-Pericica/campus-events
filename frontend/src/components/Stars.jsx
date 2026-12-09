//star rating: read only (shows the average) or a picker for the feedback form
export default function Stars({ value = 0, onChange, size = 28 }) {
    const stars = [1, 2, 3, 4, 5]
  
    if (!onChange) {
      return (
        <span className="stars" aria-label={`${value} out of 5 stars`} style={{ fontSize: size }}>
          {stars.map((n) => (
            <span key={n} className={n <= Math.round(value) ? 'star on' : 'star'}>
              ★
            </span>
          ))}
        </span>
      )
    }
  
    return (
      <span className="stars" role="radiogroup" aria-label="Rating" style={{ fontSize: size }}>
        {stars.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={n <= value ? 'star on' : 'star'}
            onClick={() => onChange(n)}
          >
            ★
          </button>
        ))}
      </span>
    )
  }