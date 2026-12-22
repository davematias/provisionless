"use client";

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@provisionless/design-system";
import { useEffect, useState, type FormEvent } from "react";

import { displayName, fetchCurrentUser, type CurrentUser } from "../../../lib/session.ts";
import {
  createUser,
  listUsers,
  updateUser,
  usersErrorMessage,
  type UpdateUserInput,
  type User,
} from "../../../lib/users.ts";

interface CreateUserForm {
  username: string;
  password: string;
  email: string;
  firstName: string;
  lastName: string;
  isAdmin: boolean;
  enabled: boolean;
}

interface EditUserDraft {
  firstName: string;
  lastName: string;
  email: string;
}

const EMPTY_CREATE_FORM: CreateUserForm = {
  username: "",
  password: "",
  email: "",
  firstName: "",
  lastName: "",
  isAdmin: false,
  enabled: true,
};

function sortUsers(users: User[]): User[] {
  return [...users].sort((left, right) => left.username.localeCompare(right.username));
}

export default function UsersPage() {
  const [currentUser, setCurrentUser] = useState<CurrentUser | undefined>();
  const [loaded, setLoaded] = useState(false);
  const [users, setUsers] = useState<User[] | undefined>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string | undefined>();
  const [statusMessage, setStatusMessage] = useState<string | undefined>();
  const [actionError, setActionError] = useState<string | undefined>();
  const [busyUsername, setBusyUsername] = useState<string | undefined>();

  const [createForm, setCreateForm] = useState<CreateUserForm>(EMPTY_CREATE_FORM);
  const [createError, setCreateError] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState<User | undefined>();
  const [editDraft, setEditDraft] = useState<EditUserDraft>({
    firstName: "",
    lastName: "",
    email: "",
  });
  const [editError, setEditError] = useState<string | undefined>();
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchCurrentUser(process.env.NEXT_PUBLIC_API_URL).then((user) => {
      if (active) {
        setCurrentUser(user);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded || !currentUser?.isAdmin) {
      return;
    }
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
  }, [loaded, currentUser, loadAttempt]);

  function replaceUser(updated: User) {
    setUsers((current) =>
      sortUsers(
        (current ?? []).map((entry) => (entry.username === updated.username ? updated : entry)),
      ),
    );
  }

  function retryLoad() {
    setLoadAttempt((attempt) => attempt + 1);
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) {
      return;
    }
    setCreating(true);
    setCreateError(undefined);
    setStatusMessage(undefined);
    setActionError(undefined);
    try {
      const created = await createUser({
        username: createForm.username.trim(),
        password: createForm.password,
        email: createForm.email.trim(),
        firstName: createForm.firstName.trim(),
        lastName: createForm.lastName.trim(),
        isAdmin: createForm.isAdmin,
        enabled: createForm.enabled,
      });
      setUsers((current) => sortUsers([...(current ?? []), created]));
      setLoadError(undefined);
      setCreateForm(EMPTY_CREATE_FORM);
      setStatusMessage(`Created user ${created.username}.`);
    } catch (caught) {
      setCreateError(usersErrorMessage(caught, "Could not create the user. Please try again."));
    } finally {
      setCreating(false);
    }
  }

  async function onUpdate(username: string, changes: UpdateUserInput, successMessage: string) {
    setBusyUsername(username);
    setActionError(undefined);
    setStatusMessage(undefined);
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
    setEditDraft({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    });
    setEditError(undefined);
    setStatusMessage(undefined);
    setActionError(undefined);
  }

  function closeEdit() {
    if (savingEdit) {
      return;
    }
    setEditing(undefined);
    setEditError(undefined);
  }

  async function onSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || savingEdit) {
      return;
    }
    setSavingEdit(true);
    setEditError(undefined);
    try {
      const updated = await updateUser(editing.username, {
        firstName: editDraft.firstName.trim(),
        lastName: editDraft.lastName.trim(),
        email: editDraft.email.trim(),
      });
      replaceUser(updated);
      setEditing(undefined);
      setStatusMessage(`Updated ${updated.username}.`);
    } catch (caught) {
      setEditError(usersErrorMessage(caught, "Could not update the user. Please try again."));
    } finally {
      setSavingEdit(false);
    }
  }

  if (!loaded) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking your permissions…
      </p>
    );
  }

  if (!currentUser) {
    return (
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Users</CardTitle>
          <CardDescription>Add and manage the people who can sign in.</CardDescription>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertDescription>
              Could not verify your account. Refresh the page and try again.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  if (!currentUser.isAdmin) {
    return (
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Users</CardTitle>
          <CardDescription>Add and manage the people who can sign in.</CardDescription>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertDescription>Only administrators can manage users.</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  const actionsDisabled = busyUsername !== undefined;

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

      <Card>
        <CardHeader>
          <CardTitle>Add user</CardTitle>
          <CardDescription>
            Create an account with a username and initial password. Share the password over a
            trusted channel or use a reset link later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="create-username">Username</Label>
                <Input
                  id="create-username"
                  autoComplete="off"
                  value={createForm.username}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, username: event.target.value }))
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
                  value={createForm.password}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, password: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-first-name">First name</Label>
                <Input
                  id="create-first-name"
                  autoComplete="given-name"
                  value={createForm.firstName}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, firstName: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-last-name">Last name</Label>
                <Input
                  id="create-last-name"
                  autoComplete="family-name"
                  value={createForm.lastName}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, lastName: event.target.value }))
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
                  value={createForm.email}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, email: event.target.value }))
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
                  checked={createForm.isAdmin}
                  onCheckedChange={(checked) =>
                    setCreateForm((current) => ({ ...current, isAdmin: checked === true }))
                  }
                />
                <Label htmlFor="create-is-admin">Administrator</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="create-enabled"
                  aria-label="Enabled"
                  checked={createForm.enabled}
                  onCheckedChange={(checked) =>
                    setCreateForm((current) => ({ ...current, enabled: checked === true }))
                  }
                />
                <Label htmlFor="create-enabled">Enabled</Label>
              </div>
            </div>
            {createError ? (
              <Alert variant="destructive">
                <AlertDescription>{createError}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" loading={creating}>
              {creating ? "Creating…" : "Create user"}
            </Button>
          </form>
        </CardContent>
      </Card>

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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => {
                  const isSelf = user.username === currentUser.username;
                  const disableSelf = isSelf && user.enabled;
                  const demoteSelf = isSelf && user.isAdmin;
                  return (
                    <TableRow key={user.username}>
                      <TableCell className="font-medium">{displayName(user)}</TableCell>
                      <TableCell className="text-muted-foreground">{user.username}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>
                        <Badge variant={user.isAdmin ? "default" : "secondary"}>
                          {user.isAdmin ? "Administrator" : "Member"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.enabled ? "secondary" : "destructive"}>
                          {user.enabled ? "Enabled" : "Disabled"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Edit ${user.username}`}
                            onClick={() => openEdit(user)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`${user.enabled ? "Disable" : "Enable"} ${user.username}`}
                            onClick={() => void onToggleEnabled(user)}
                            disabled={actionsDisabled || disableSelf}
                            title={disableSelf ? "You cannot disable your own account." : undefined}
                          >
                            {user.enabled ? "Disable" : "Enable"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`${user.isAdmin ? "Remove admin" : "Make admin"} ${user.username}`}
                            onClick={() => void onToggleAdmin(user)}
                            disabled={actionsDisabled || demoteSelf}
                            title={
                              demoteSelf ? "You cannot remove your own admin access." : undefined
                            }
                          >
                            {user.isAdmin ? "Remove admin" : "Make admin"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            closeEdit();
          }
        }}
      >
        {editing ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit user</DialogTitle>
              <DialogDescription>
                Update the profile details for {editing.username}.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={onSaveEdit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-first-name">First name</Label>
                <Input
                  id="edit-first-name"
                  autoComplete="given-name"
                  value={editDraft.firstName}
                  onChange={(event) =>
                    setEditDraft((current) => ({ ...current, firstName: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-last-name">Last name</Label>
                <Input
                  id="edit-last-name"
                  autoComplete="family-name"
                  value={editDraft.lastName}
                  onChange={(event) =>
                    setEditDraft((current) => ({ ...current, lastName: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  autoComplete="email"
                  value={editDraft.email}
                  onChange={(event) =>
                    setEditDraft((current) => ({ ...current, email: event.target.value }))
                  }
                  required
                />
              </div>
              {editError ? (
                <Alert variant="destructive">
                  <AlertDescription>{editError}</AlertDescription>
                </Alert>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeEdit} disabled={savingEdit}>
                  Cancel
                </Button>
                <Button type="submit" loading={savingEdit}>
                  {savingEdit ? "Saving…" : "Save changes"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
