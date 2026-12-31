import { Variable } from "astal";
import AstalHyprland from "gi://AstalHyprland";
import Gio from "gi://Gio";
import { Logger } from "./lang/log";

const REFRESH_EVENTS = ["monitoraddedv2", "monitorremoved", "moveworkspacev2"];

const logger = Logger.get({ name: "HyprlandSync" });
const hyprlandService = AstalHyprland.get_default();

export const hyprlandSynced = new Variable(0);

function finished(
    start: (callback: (source: unknown, result: Gio.AsyncResult) => void) => void,
    finish: (result: Gio.AsyncResult) => void
): Promise<void> {
    return new Promise((resolve, reject) => {
        start((_, result) => {
            try {
                finish(result);
                resolve();
            } catch (e) {
                reject(e);
            }
        });
    });
}

async function refresh(): Promise<void> {
    await finished(
        callback => hyprlandService.sync_workspaces(callback),
        result => hyprlandService.sync_workspaces_finish(result)
    );
    await finished(
        callback => hyprlandService.sync_clients(callback),
        result => hyprlandService.sync_clients_finish(result)
    );
    hyprlandSynced.set(hyprlandSynced.get() + 1);
}

hyprlandService.connect("event", (_, event: string) => {
    if (REFRESH_EVENTS.includes(event)) {
        refresh().catch(e => logger.error(`Failed refreshing after ${event}`, e));
    }
});
