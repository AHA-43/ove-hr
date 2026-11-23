import { router } from "expo-router";
import { useState } from "react";
import { alertBox } from "@/components/Dialog";
import { Button, Chips, Field, Screen, Text } from "@/components/ui";
import { friendlyError, getTeamBranches, postAnnouncement } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

const DAYS = [
  { value: 1, key: "ann.d1" },
  { value: 3, key: "ann.d3" },
  { value: 7, key: "ann.d7" },
  { value: 14, key: "ann.d14" },
  { value: 30, key: "ann.d30" },
] as const;

/** Branch manager: post an announcement to one branch or all of them. */
export default function AnnounceNew() {
  const branches = useAsync(() => getTeamBranches().catch(() => [] as string[]));
  const [branch, setBranch] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    if (!title.trim()) return setError(tr("ann.err_title"));
    setBusy(true);
    try {
      await postAnnouncement(branch, title.trim(), body.trim(), days);
      alertBox(tr("ann.new"), tr("ann.sent"));
      router.back();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("ann.f_branch")}
      </Text>
      <Chips
        options={[{ value: "", label: tr("ann.all_branches") }, ...(branches.data ?? []).map((b) => ({ value: b, label: b }))]}
        value={branch}
        onChange={setBranch}
      />
      <Field label={tr("ann.f_title")} value={title} onChangeText={setTitle} maxLength={120} />
      <Field label={tr("ann.f_body")} value={body} onChangeText={setBody} maxLength={1000} multiline />
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("ann.f_days")}
      </Text>
      <Chips options={DAYS.map((d) => ({ value: d.value as number, label: tr(d.key) }))} value={days} onChange={setDays} />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("ann.send")} icon="megaphone-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}
