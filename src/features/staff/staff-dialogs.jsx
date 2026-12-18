'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { PasswordField, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { MIN_PASSWORD_LENGTH } from '@/features/settings/change-password-card';
import { createStaff, resetStaffPassword } from '@/services/api/admin-api';
import { passwordFieldError } from '@/features/staff/password-confirm-dialog';
import { ApiError, describeApiError, getErrorMessage, toApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What each role can do, shown when choosing one and on the staff page. */
export const ROLE_INFO = {
  ADMIN: { label: 'Admin', description: 'Runs the shop: orders, products, stock, customers, returns and reviews.' },
  SUPER_ADMIN: { label: 'Super admin', description: 'Everything an admin can do, plus staff logins, store settings and the Firebase connection.' },
  RIDER: { label: 'Rider', description: 'Delivers orders and collects returns. Sees only their own deliveries and pickups, nothing else.' },
};

/** Two cards that act as one radio group, so each role's meaning is visible while choosing. */
function RolePicker({ value, onChange, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium text-fg">Role</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {Object.entries(ROLE_INFO).map(([key, info]) => (
          <label
            key={key}
            className={cn(
              'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40',
              value === key ? 'border-primary bg-primary-soft/40' : 'border-line hover:bg-bg'
            )}>
            <input type="radio" name="role" value={key} checked={value === key} onChange={() => onChange(key)} className="mt-0.5 h-4 w-4 accent-primary" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                {key === 'SUPER_ADMIN' ? <Icon name="staff" className="h-4 w-4 text-primary" /> : null}
                {info.label}
              </span>
              <span className="block text-xs text-muted">{info.description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AddStaffDialog({ open, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} wide title="Add staff login" description="They sign in with this email and the starting password.">
      <AddStaffForm onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function AddStaffForm({ onClose, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('ADMIN');
  const [password, setPassword] = useState('');
  const [ownPassword, setOwnPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    const found = {};
    if (name.trim() === '') found['name'] = 'Enter a name.';
    if (!EMAIL_PATTERN.test(email.trim())) found['email'] = 'Enter a valid email address.';
    if (password.length < MIN_PASSWORD_LENGTH) found['password'] = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    if (ownPassword === '') found['ownPassword'] = 'Enter your password to confirm.';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      return;
    }

    setIsSaving(true);
    try {
      await createStaff({ name: name.trim(), email: email.trim(), password, role, currentPassword: ownPassword });
      toast.success(`${name.trim()} can now sign in.`);
      onSaved();
      onClose();
    } catch (error) {
      const failure = toApiError(error);
      const forOwn = passwordFieldError(failure);
      if (failure instanceof ApiError && failure.code === 'ADMIN_EXISTS') {
        setErrors({ email: 'A staff login with this email already exists.' });
      } else if (forOwn) {
        setErrors({ ownPassword: forOwn });
        setOwnPassword('');
      } else {
        setFormError(describeApiError(failure));
      }
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} error={errors['name']} disabled={isSaving} autoFocus />
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors['email']}
          disabled={isSaving}
        />
      </div>
      <RolePicker value={role} onChange={setRole} disabled={isSaving} />
      <PasswordField
        label="Starting password"
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters. Tell them to change it after signing in.`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors['password']}
        disabled={isSaving}
      />
      <PasswordField
        label="Your password"
        autoComplete="current-password"
        hint="Confirms this new login with your own password."
        value={ownPassword}
        onChange={(e) => setOwnPassword(e.target.value)}
        error={errors['ownPassword']}
        disabled={isSaving}
      />
      <ModalActions>
        <Button onClick={onClose} disabled={isSaving}>
          Not now
        </Button>
        <Button type="submit" variant="primary" loading={isSaving}>
          Add login
        </Button>
      </ModalActions>
    </form>
  );
}

export function ResetPasswordDialog({ staff, onClose }) {
  return (
    <Modal open={staff !== null} onClose={onClose} title="Reset password" description={staff ? `${staff.name} · ${staff.email}` : undefined}>
      {staff ? <ResetPasswordForm staff={staff} onClose={onClose} /> : null}
    </Modal>
  );
}

function ResetPasswordForm({ staff, onClose }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [ownPassword, setOwnPassword] = useState('');
  const [ownError, setOwnError] = useState();
  const [error, setError] = useState();
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    const tooShort = password.length < MIN_PASSWORD_LENGTH;
    setError(tooShort ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : undefined);
    setOwnError(ownPassword === '' ? 'Enter your password to confirm.' : undefined);
    if (tooShort || ownPassword === '') {
      return;
    }
    setFormError(null);
    setIsSaving(true);
    try {
      await resetStaffPassword(staff.id, password, ownPassword);
      toast.success(`${staff.name}'s password was reset and they were signed out.`);
      onClose();
    } catch (error) {
      const failure = toApiError(error);
      const forOwn = passwordFieldError(failure);
      if (forOwn) {
        setOwnError(forOwn);
        setOwnPassword('');
      } else {
        setFormError(getErrorMessage(failure));
      }
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
        <Icon name="alert" className="mt-0.5 h-4 w-4" />
        <span>They are signed out everywhere at once and must sign in with the new password. Tell it to them in person.</span>
      </p>
      {formError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <PasswordField
        label="New password"
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={error}
        disabled={isSaving}
        autoFocus
      />
      <PasswordField
        label="Your password"
        autoComplete="current-password"
        hint="Confirms this change with your own password."
        value={ownPassword}
        onChange={(e) => setOwnPassword(e.target.value)}
        error={ownError}
        disabled={isSaving}
      />
      <ModalActions>
        <Button onClick={onClose} disabled={isSaving}>
          Not now
        </Button>
        <Button type="submit" variant="primary" loading={isSaving}>
          Reset password
        </Button>
      </ModalActions>
    </form>
  );
}
