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

  function remove(id: string) {
    alertBox(tr("ann.delete"), tr("ann.delete_msg"), [
      { text: tr("common.dismiss"), style: "cancel" },
      {
        text: tr("ann.delete"),
        style: "destructive",
        onPress: () => deleteAnnouncement(id).then(retry, (e) => alertBox(tr("common.cancel_failed"), friendlyError(e))),
      },
    ]);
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
        <Empty icon="megaphone-outline" title={tr("ann.title")} />
      ) : (
        data.map((a) => <AnnouncementItem key={a.id} a={a} onDelete={a.mine ? () => remove(a.id) : undefined} />)
      )}
    </Screen>
  );
}
