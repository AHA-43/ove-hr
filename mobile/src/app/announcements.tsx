import { useState } from "react";
import { undoable } from "@/components/Toast";
import { router } from "expo-router";
import { View } from "react-native";
import { AnnouncementItem } from "@/components/Announcements";
import { alertBox } from "@/components/Dialog";
import { Button, Empty, ErrorState, Loading, Screen } from "@/components/ui";
import { deleteAnnouncement, friendlyError, getAnnouncements, isBranchManager } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

export default function Announcements() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getAnnouncements);
  const manager = useAsync(() => isBranchManager().catch(() => false));

  const [hidden, setHidden] = useState<string[]>([]);
  function remove(id: string) {
    undoable({
      text: tr("ann.deleted"),
      hide: (h) => setHidden((x) => (h ? [...x, id] : x.filter((k) => k !== id))),
      commit: () => deleteAnnouncement(id),
      onDone: retry,
      onFail: (e) => alertBox(tr("common.cancel_failed"), friendlyError(e)),
    });
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      
      {manager.data ? (
        <View style={{ marginBottom: space(4) }}>
          <Button title={tr("ann.new")} icon="megaphone-outline" onPress={() => router.push("/announce-new")} />
        </View>
      ) : null}
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="megaphone-outline" title={tr("ann.title")} {...(manager.data ? { action: { title: tr("ann.new"), icon: "megaphone-outline" as const, onPress: () => router.push("/announce-new") } } : {})} />
      ) : (
        data.filter((a) => !hidden.includes(a.id)).map((a) => <AnnouncementItem key={a.id} a={a} onDelete={a.mine ? () => remove(a.id) : undefined} />)
      )}
    </Screen>
  );
}
