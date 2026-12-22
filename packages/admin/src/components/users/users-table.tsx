"use client";

import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@provisionless/design-system";

import { displayName } from "../../lib/session.ts";
import type { User } from "../../lib/users.ts";

interface UsersTableProps {
  users: User[];
  currentUsername: string;
  busyUsername: string | undefined;
  onEdit: (user: User) => void;
  onToggleEnabled: (user: User) => void;
  onToggleAdmin: (user: User) => void;
}

export default function UsersTable({
  users,
  currentUsername,
  busyUsername,
  onEdit,
  onToggleEnabled,
  onToggleAdmin,
}: UsersTableProps) {
  const actionsDisabled = busyUsername !== undefined;

  return (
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
          const isSelf = user.username === currentUsername;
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
                    onClick={() => onEdit(user)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${user.enabled ? "Disable" : "Enable"} ${user.username}`}
                    onClick={() => onToggleEnabled(user)}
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
                    onClick={() => onToggleAdmin(user)}
                    disabled={actionsDisabled || demoteSelf}
                    title={demoteSelf ? "You cannot remove your own admin access." : undefined}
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
  );
}
