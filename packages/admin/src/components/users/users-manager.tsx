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
} from "@provisionless/design-system";
import { useEffect, useState } from "react";

import type { CurrentUser } from "../../lib/session.ts";
import {
  listUsers,
  updateUser,
  usersErrorMessage,
  type UpdateUserInput,
  type User,
} from "../../lib/users.ts";
import UserCreateForm from "./user-create-form.tsx";
import UserEditDialog from "./user-edit-dialog.tsx";
import UsersTable from "./users-table.tsx";

interface UsersManagerProps {
  currentUser: CurrentUser;
}

function sortUsers(users: User[]): User[] {
  return [...users].sort((left, right) => left.username.localeCompare(right.username));
}

export default function UsersManager({ currentUser }: UsersManagerProps) {
  const [users, setUsers] = useState<User[] | undefined>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string | undefined>();
  const [statusMessage, setStatusMessage] = useState<string | undefined>();
  const [actionError, setActionError] = useState<string | undefined>();
  const [busyUsername, setBusyUsername] = useState<string | undefined>();
  const [editing, setEditing] = useState<User | undefined>();

  useEffect(() => {
    let active = true;
    setLoadError(undefined);
    setUsers(undefined);
    void listUsers()
      .then((list) => {
        if (active) {
          setUsers(sortUsers(list));
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setUsers(undefined);
          setLoadError(usersErrorMessage(caught, "Could not load users. Please try again."));
        }
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  function replaceUser(updated: User) {
    setUsers((current) =>
      sortUsers(
        (current ?? []).map((entry) => (entry.username === updated.username ? updated : entry)),
      ),
    );
  }

  function clearFeedback() {
    setStatusMessage(undefined);
    setActionError(undefined);
  }

  function retryLoad() {
    setLoadAttempt((attempt) => attempt + 1);
  }

  function onCreated(created: User) {
    setUsers((current) => sortUsers([...(current ?? []), created]));
    setLoadError(undefined);
    setStatusMessage(`Created user ${created.username}.`);
  }

  async function onUpdate(username: string, changes: UpdateUserInput, successMessage: string) {
    setBusyUsername(username);
    clearFeedback();
    try {
      const updated = await updateUser(username, changes);
      replaceUser(updated);
      setStatusMessage(successMessage);
    } catch (caught) {
      setActionError(usersErrorMessage(caught, "Could not update the user. Please try again."));
    } finally {
      setBusyUsername(undefined);
    }
  }

  async function onToggleEnabled(user: User) {
    if (busyUsername !== undefined) {
      return;
    }
    await onUpdate(
      user.username,
      { enabled: !user.enabled },
      user.enabled ? `Disabled ${user.username}.` : `Enabled ${user.username}.`,
    );
  }

  async function onToggleAdmin(user: User) {
    if (busyUsername !== undefined) {
      return;
    }
    await onUpdate(
      user.username,
      { isAdmin: !user.isAdmin },
      user.isAdmin
        ? `Removed admin access from ${user.username}.`
        : `Granted admin access to ${user.username}.`,
    );
  }

  function openEdit(user: User) {
    setEditing(user);
    clearFeedback();
  }

  function onUpdated(updated: User) {
    replaceUser(updated);
    setEditing(undefined);
    setStatusMessage(`Updated ${updated.username}.`);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">
          Add accounts for your team, update their details, and manage access.
        </p>
      </div>

      {statusMessage ? (
        <Alert>
          <AlertDescription>{statusMessage}</AlertDescription>
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <UserCreateForm onCreated={onCreated} onSubmitStart={clearFeedback} />

      <Card>
        <CardHeader>
          <CardTitle>All users</CardTitle>
          <CardDescription>Everyone who can sign in to this deployment.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {loadError ? (
            <div className="space-y-3">
              <Alert variant="destructive">
                <AlertDescription>{loadError}</AlertDescription>
              </Alert>
              <Button type="button" variant="outline" onClick={retryLoad}>
                Try again
              </Button>
            </div>
          ) : users === undefined ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading users…
            </p>
          ) : users.length === 0 ? (
            <p className="text-sm text-muted-foreground">No users found.</p>
          ) : (
            <UsersTable
              users={users}
              currentUsername={currentUser.username}
              busyUsername={busyUsername}
              onEdit={openEdit}
              onToggleEnabled={(user) => void onToggleEnabled(user)}
              onToggleAdmin={(user) => void onToggleAdmin(user)}
            />
          )}
        </CardContent>
      </Card>

      {editing ? (
        <UserEditDialog
          key={editing.username}
          user={editing}
          onClose={() => setEditing(undefined)}
          onUpdated={onUpdated}
        />
      ) : null}
    </div>
  );
}
