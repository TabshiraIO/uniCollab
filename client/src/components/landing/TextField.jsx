import { useId, useState } from "react";

export default function TextField({ label, name, type = "text", value, onChange, error, ...rest }) {
  const id = useId();
  const errId = `${id}-err`;
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="field">
      <label htmlFor={id} className="visually-hidden">{label}</label>
      <div className="field-box">
        <input
          id={id}
          name={name}
          type={isPassword && shown ? "text" : type}
          value={value}
          onChange={onChange}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errId : undefined}
          placeholder={rest.placeholder ?? label}
          {...rest}
        />
        {isPassword && (
          <button type="button" className="reveal" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {error && <p className="field-error" id={errId}>{error}</p>}
    </div>
  );
}
