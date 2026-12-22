"use client";

import {
  Alert,
  AlertDescription,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@provisionless/design-system";
import { useEffect, useState } from "react";

import UsersManager from "../../../components/users/users-manager.tsx";
import { fetchCurrentUser, type CurrentUser } from "../../../lib/session.ts";

function UsersMessage({ message }: { message: string }) {
  return (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Users</CardTitle>
        <CardDescription>Add and manage the people who can sign in.</CardDescription>
      </CardHeader>
      <CardContent>
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}

export default function UsersPage() {
  const [currentUser, setCurrentUser] = useState<CurrentUser | undefined>();
  const [loaded, setLoaded] = useState(false);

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

  if (!loaded) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking your permissions…
      </p>
    );
  }

  if (!currentUser) {
    return (
      <UsersMessage message="Could not verify your account. Refresh the page and try again." />
    );
  }

  if (!currentUser.isAdmin) {
    return <UsersMessage message="Only administrators can manage users." />;
  }

  return <UsersManager currentUser={currentUser} />;
}
