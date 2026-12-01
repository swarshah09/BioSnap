import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import s from './forms.module.scss';

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  children: (a: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  className?: string;
}

/** Label + control + plain-language error, wired together for screen readers (aria-describedby / aria-invalid). */
export function Field({ label, error, hint, children, className = '' }: FieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const describedBy = [hint ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`${s.field} ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy, invalid: !!error })}
      {hint && (
        <p id={`${id}-h`} className={s.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-e`} className={s.error}>
          <CircleAlert size={16} aria-hidden /> {t(error, { defaultValue: error })}
        </p>
      )}
    </div>
  );
}

type WithField<T> = T & { label: string; error?: string; hint?: string };

export const TextField = forwardRef<HTMLInputElement, WithField<InputHTMLAttributes<HTMLInputElement>>>(
  function TextField({ label, error, hint, className, ...rest }, ref) {
    return (
      <Field label={label} error={error} hint={hint} className={className}>
        {(a) => (
          <input ref={ref} id={a.id} aria-describedby={a.describedBy} aria-invalid={a.invalid} {...rest} />
        )}
      </Field>
    );
  },
);
export const SelectField = forwardRef<HTMLSelectElement, WithField<SelectHTMLAttributes<HTMLSelectElement>>>(
  function SelectField({ label, error, hint, className, children, ...rest }, ref) {
    return (
      <Field label={label} error={error} hint={hint} className={className}>
        {(a) => (
          <select ref={ref} id={a.id} aria-describedby={a.describedBy} aria-invalid={a.invalid} {...rest}>
            {children}
          </select>
        )}
      </Field>
    );
  },
);
export const TextAreaField = forwardRef<
  HTMLTextAreaElement,
  WithField<TextareaHTMLAttributes<HTMLTextAreaElement>>
>(function TextAreaField({ label, error, hint, className, ...rest }, ref) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(a) => (
        <textarea
          ref={ref}
          id={a.id}
          rows={3}
          aria-describedby={a.describedBy}
          aria-invalid={a.invalid}
          {...rest}
        />
      )}
    </Field>
  );
});
