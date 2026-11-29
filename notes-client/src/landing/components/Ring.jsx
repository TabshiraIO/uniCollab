/* One still round ring with a soft glow around the form.
   size = ring diameter in px, formWidth = form width in px. */
export default function Ring({ size = 340, formWidth = 260, children }) {
  return (
    <div className="ring" style={{ "--ring-d": `${size}px`, "--form-w": `${formWidth}px` }}>
      <i aria-hidden="true" />
      <div className="ring-body">{children}</div>
    </div>
  );
}
