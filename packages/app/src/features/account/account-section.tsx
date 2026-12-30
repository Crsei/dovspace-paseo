import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { StyleSheet } from "react-native-unistyles";
import { ArrowUpRight, CircleUserRound, LogOut, RefreshCw } from "lucide-react-native";
import { AppearanceText as Text } from "@/appearance/text";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FormTextInput } from "@/components/ui/form-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { settingsStyles } from "@/styles/settings";
import { confirmDialog } from "@/utils/confirm-dialog";
import { buildSettingsSectionRoute } from "@/utils/host-routes";
import type { AccountSnapshot } from "./adapter";
import type { AccountState } from "./controller";
import { account, useAccount } from "./use-account";

function Notice({ issue }: Pick<AccountState, "issue">) {
  const { t } = useTranslation();
  if (!issue) return null;
  return (
    <Alert
      testID="account-notice"
      variant={issue === "cancelled" ? "info" : "warning"}
      description={t(`dovspaceAccount.errors.${issue}`)}
    />
  );
}

function retry() {
  void account.refresh();
}

function SignInActions({ state, onLocal }: { state: AccountState; onLocal?: () => void }) {
  const { t } = useTranslation();
  if (state.operation === "signIn") {
    return (
      <View style={styles.buttons}>
        <Text style={settingsStyles.rowHint}>{t("dovspaceAccount.waiting")}</Text>
        <Button variant="outline" testID="account-cancel" onPress={account.cancel}>
          {t("common.actions.cancel")}
        </Button>
      </View>
    );
  }
  if (state.status === "offline") {
    return (
      <View style={styles.buttons}>
        <Button variant="outline" loading={state.operation === "refresh"} onPress={retry}>
          {t("common.actions.retry")}
        </Button>
        <Button variant="ghost" onPress={account.signOut}>
          {t("dovspaceAccount.signOut")}
        </Button>
      </View>
    );
  }
  return (
    <View style={styles.buttons}>
      <Button
        testID="account-sign-in"
        leftIcon={CircleUserRound}
        variant="default"
        disabled={Boolean(state.operation)}
        onPress={account.signIn}
      >
        {t("dovspaceAccount.signIn")}
      </Button>
      {onLocal ? (
        <Button variant="outline" testID="account-local-mode" onPress={onLocal}>
          {t("dovspaceAccount.local")}
        </Button>
      ) : null}
    </View>
  );
}

/** Both a hostless installation and a desktop with its own daemon can opt in here. */
export function WelcomeAccount() {
  const { t } = useTranslation();
  const router = useRouter();
  const state = useAccount();
  const [local, setLocal] = useState(false);
  const onLocal = useCallback(() => setLocal(true), []);
  const manage = useCallback(
    () => router.push(buildSettingsSectionRoute("dovspace-account")),
    [router],
  );
  if (state.status === "initial" || state.status === "disabled") return null;
  if (local && state.status === "local") return null;
  return (
    <View style={styles.welcome} testID="welcome-account">
      <Notice issue={state.issue} />
      {state.snapshot ? (
        <SettingsCard>
          <SettingsRow
            label={state.snapshot.profile.displayName}
            hint={state.snapshot.profile.email}
          >
            <Button variant="outline" onPress={manage}>
              {t("dovspaceAccount.manage")}
            </Button>
          </SettingsRow>
        </SettingsCard>
      ) : (
        <>
          <Text style={settingsStyles.rowHint}>{t("dovspaceAccount.localHint")}</Text>
          <SignInActions state={state} onLocal={onLocal} />
        </>
      )}
    </View>
  );
}

function Profile({ profile, state }: { profile: AccountSnapshot["profile"]; state: AccountState }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile.displayName);
  const name = draft.trim();
  const canSave =
    !state.operation && name.length > 0 && name.length <= 80 && name !== profile.displayName;
  const save = useCallback(() => {
    if (canSave) void account.update(profile.sessionId, name, profile.version);
  }, [canSave, profile.sessionId, profile.version, name]);
  const startEdit = useCallback(() => setEditing(true), []);
  const cancelEdit = useCallback(() => {
    setDraft(profile.displayName);
    setEditing(false);
  }, [profile.displayName]);
  const avatar = useMemo(
    () => (
      <View style={styles.avatar} accessible={false}>
        <Text style={styles.initial}>
          {Array.from(profile.displayName.trim() || profile.email)[0]?.toUpperCase()}
        </Text>
      </View>
    ),
    [profile.displayName, profile.email],
  );
  const verified = useMemo(
    () =>
      profile.emailVerified ? (
        <StatusBadge label={t("dovspaceAccount.verified")} variant="success" size="xs" />
      ) : null,
    [profile.emailVerified, t],
  );
  return (
    <SettingsCard testID="account-profile">
      <SettingsRow
        label={profile.displayName}
        hint={profile.email}
        labelAccessory={verified}
        leading={avatar}
      >
        {!editing ? (
          <Button
            variant="outline"
            disabled={Boolean(state.operation)}
            onPress={startEdit}
            testID="account-edit-name"
          >
            {t("dovspaceAccount.edit")}
          </Button>
        ) : null}
      </SettingsRow>
      {editing ? (
        <View style={styles.form}>
          <Field label={t("dovspaceAccount.displayName")}>
            <FormTextInput
              autoFocus
              testID="account-display-name"
              accessibilityLabel={t("dovspaceAccount.displayName")}
              initialValue={profile.displayName}
              onChangeText={setDraft}
              onSubmitEditing={save}
              maxLength={80}
              editable={!state.operation}
              returnKeyType="done"
            />
          </Field>
          <View style={styles.buttons}>
            <Button
              testID="account-save-name"
              disabled={!canSave}
              loading={state.operation === "update"}
              onPress={save}
            >
              {t("common.actions.save")}
            </Button>
            <Button variant="ghost" disabled={Boolean(state.operation)} onPress={cancelEdit}>
              {t("common.actions.cancel")}
            </Button>
          </View>
        </View>
      ) : null}
    </SettingsCard>
  );
}

function ServiceRow({
  service,
  current,
  busy,
}: {
  service: AccountSnapshot["services"][number];
  current: string;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const open = useCallback(() => void account.open(current, service.id), [current, service.id]);
  const remove = useCallback(async () => {
    if (
      await confirmDialog({
        title: t("dovspaceAccount.removeTitle", { name: service.name }),
        message: t("dovspaceAccount.removeHint"),
        confirmLabel: t("dovspaceAccount.remove"),
        cancelLabel: t("common.actions.cancel"),
        destructive: true,
      })
    )
      await account.remove(current, service.id);
  }, [t, service.name, service.id, current]);
  return (
    <SettingsRow label={service.name} hint={service.origin}>
      <View style={styles.buttons}>
        <Button variant="ghost" disabled={busy} onPress={remove}>
          {t("dovspaceAccount.remove")}
        </Button>
        <Button variant="outline" leftIcon={ArrowUpRight} disabled={busy} onPress={open}>
          {t("dovspaceAccount.openTeam")}
        </Button>
      </View>
    </SettingsRow>
  );
}

function SessionRow({
  session,
  current,
  busy,
}: {
  session: AccountSnapshot["sessions"][number];
  current: string;
  busy: boolean;
}) {
  const { t, i18n } = useTranslation();
  const revoke = useCallback(async () => {
    if (
      await confirmDialog({
        title: t("dovspaceAccount.revokeTitle", { name: session.label }),
        message: t("dovspaceAccount.revokeHint"),
        confirmLabel: t("dovspaceAccount.revoke"),
        cancelLabel: t("common.actions.cancel"),
        destructive: true,
      })
    )
      await account.revoke(current, session.id);
  }, [t, session.label, session.id, current]);
  return (
    <SettingsRow
      label={session.label}
      hint={t("dovspaceAccount.lastActive", {
        date: new Date(session.lastUsedAt).toLocaleString(i18n.language),
      })}
    >
      {session.current ? (
        <StatusBadge label={t("dovspaceAccount.current")} variant="success" />
      ) : (
        <Button variant="outline" testID="account-revoke" disabled={busy} onPress={revoke}>
          {t("dovspaceAccount.revoke")}
        </Button>
      )}
    </SettingsRow>
  );
}

export function AccountSection() {
  const { t } = useTranslation();
  const state = useAccount();
  const { snapshot, operation, issue } = state;
  const busy = Boolean(operation);
  const current = snapshot?.profile.sessionId;
  const signOut = useCallback(async () => {
    if (
      (await confirmDialog({
        title: t("dovspaceAccount.signOutTitle"),
        message: t("dovspaceAccount.signOutHint"),
        confirmLabel: t("dovspaceAccount.signOut"),
        cancelLabel: t("common.actions.cancel"),
        destructive: true,
      })) &&
      account.getState().snapshot?.profile.sessionId === current
    )
      await account.signOut();
  }, [t, current]);
  const revokeAll = useCallback(async () => {
    if (
      current &&
      (await confirmDialog({
        title: t("dovspaceAccount.revokeAllTitle"),
        message: t("dovspaceAccount.revokeAllHint"),
        confirmLabel: t("dovspaceAccount.revokeAll"),
        cancelLabel: t("common.actions.cancel"),
        destructive: true,
      }))
    )
      await account.revokeAll(current);
  }, [t, current]);
  const refresh = useMemo(
    () => (
      <Button
        size="sm"
        variant="ghost"
        testID="account-refresh"
        leftIcon={RefreshCw}
        disabled={busy}
        loading={operation === "refresh"}
        onPress={retry}
      >
        {t("dovspaceAccount.refresh")}
      </Button>
    ),
    [t, busy, operation],
  );
  if (state.status === "initial")
    return <Text style={settingsStyles.rowHint}>{t("common.loading")}</Text>;
  if (!snapshot || !current) {
    const disabled = state.status === "disabled";
    return (
      <SettingsSection title={t("dovspaceAccount.profile")} testID="account-settings">
        <Notice issue={issue} />
        <SettingsCard>
          <View style={styles.form}>
            <Text style={settingsStyles.rowTitle}>
              {state.status === "offline"
                ? t("dovspaceAccount.offline")
                : t("dovspaceAccount.localTitle")}
            </Text>
            <Text style={settingsStyles.rowHint}>
              {disabled ? t("dovspaceAccount.localOnly") : t("dovspaceAccount.localHint")}
            </Text>
            {disabled ? null : <SignInActions state={state} />}
            {state.status === "local" && !busy ? (
              <Text style={settingsStyles.rowHint}>{t("dovspaceAccount.authHint")}</Text>
            ) : null}
          </View>
        </SettingsCard>
      </SettingsSection>
    );
  }

  const { profile, sessions, services } = snapshot;
  return (
    <>
      <SettingsSection title={t("dovspaceAccount.profile")} testID="account-settings">
        <Notice issue={issue} />
        {issue === "reauth_required" || operation === "signIn" ? (
          <SignInActions state={state} />
        ) : null}
        {snapshot.storage === "session" ? (
          <Alert variant="info" description={t("dovspaceAccount.sessionOnly")} />
        ) : null}
        <Profile key={`${current}:${profile.version}`} profile={profile} state={state} />
      </SettingsSection>
      <SettingsSection title={t("dovspaceAccount.teams")}>
        <SettingsCard testID="account-teams">
          {services.length ? (
            services.map((service) => (
              <ServiceRow key={service.id} current={current} service={service} busy={busy} />
            ))
          ) : (
            <SettingsRow
              label={t("dovspaceAccount.emptyTeams")}
              hint={t("dovspaceAccount.howToConnect")}
            />
          )}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("dovspaceAccount.devices")} trailing={refresh}>
        <SettingsCard testID="account-sessions">
          {sessions.map((session) => (
            <SessionRow key={session.id} current={current} session={session} busy={busy} />
          ))}
          <View style={styles.form}>
            <View style={styles.buttons}>
              <Button
                variant="outline"
                testID="account-sign-out"
                leftIcon={LogOut}
                disabled={busy}
                onPress={signOut}
              >
                {t("dovspaceAccount.signOut")}
              </Button>
              <Button
                variant="ghost"
                testID="account-revoke-all"
                disabled={busy}
                loading={operation === "revokeAll"}
                onPress={revokeAll}
              >
                {t("dovspaceAccount.revokeAll")}
              </Button>
            </View>
            <Text style={settingsStyles.rowHint}>{t("dovspaceAccount.signOutHint")}</Text>
          </View>
        </SettingsCard>
      </SettingsSection>
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  avatar: {
    width: theme.spacing[8],
    height: theme.spacing[8],
    backgroundColor: theme.colors.surface2,
    borderRadius: theme.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
  },
  form: { padding: theme.spacing[4], gap: theme.spacing[3] },
  welcome: { marginBottom: theme.spacing[4], gap: theme.spacing[3] },
  buttons: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: theme.spacing[2] },
}));
