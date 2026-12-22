"use client";

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
} from "@provisionless/design-system";
import { useState, type FormEvent } from "react";

import { createUser, usersErrorMessage, type User } from "../../lib/users.ts";

interface UserCreateFormProps {
  onCreated: (user: User) => void;
  onSubmitStart?: () => void;
}

interface CreateUserForm {
  username: string;
  password: string;
  email: string;
  firstName: string;
  lastName: string;
  isAdmin: boolean;
  enabled: boolean;
}

const EMPTY_FORM: CreateUserForm = {
  username: "",
  password: "",
  email: "",
  firstName: "",
  lastName: "",
  isAdmin: false,
  enabled: true,
};

export default function UserCreateForm({ onCreated, onSubmitStart }: UserCreateFormProps) {
  const [form, setForm] = useState<CreateUserForm>(EMPTY_FORM);
  const [error, setError] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) {
      return;
    }
    setCreating(true);
    setError(undefined);
    onSubmitStart?.();
    try {
      const created = await createUser({
        username: form.username.trim(),
        password: form.password,
        email: form.email.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        isAdmin: form.isAdmin,
        enabled: form.enabled,
      });
      setForm(EMPTY_FORM);
      onCreated(created);
    } catch (caught) {
      setError(usersErrorMessage(caught, "Could not create the user. Please try again."));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add user</CardTitle>
        <CardDescription>
          Create an account with a username and initial password. Share the password over a trusted
          channel or use a reset link later.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="create-username">Username</Label>
              <Input
                id="create-username"
                autoComplete="off"
                value={form.username}
                onChange={(event) =>
                  setForm((current) => ({ ...current, username: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-password">Password</Label>
              <Input
                id="create-password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(event) =>
                  setForm((current) => ({ ...current, password: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-first-name">First name</Label>
              <Input
                id="create-first-name"
                autoComplete="given-name"
                value={form.firstName}
                onChange={(event) =>
                  setForm((current) => ({ ...current, firstName: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-last-name">Last name</Label>
              <Input
                id="create-last-name"
                autoComplete="family-name"
                value={form.lastName}
                onChange={(event) =>
                  setForm((current) => ({ ...current, lastName: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="create-email">Email</Label>
              <Input
                id="create-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({ ...current, email: event.target.value }))
                }
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Checkbox
                id="create-is-admin"
                aria-label="Administrator"
                checked={form.isAdmin}
                onCheckedChange={(checked) =>
                  setForm((current) => ({ ...current, isAdmin: checked === true }))
                }
              />
              <Label htmlFor="create-is-admin">Administrator</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="create-enabled"
                aria-label="Enabled"
                checked={form.enabled}
                onCheckedChange={(checked) =>
                  setForm((current) => ({ ...current, enabled: checked === true }))
                }
              />
              <Label htmlFor="create-enabled">Enabled</Label>
            </div>
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" loading={creating}>
            {creating ? "Creating…" : "Create user"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
