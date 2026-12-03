//a normal <a> but for our hash routes
export default function Link({ to, children, ...rest }) {
    return (
      <a href={`#${to}`} {...rest}>
        {children}
      </a>
    )
  }