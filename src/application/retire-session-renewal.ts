const RETIRED_ALARM_PREFIX = "arw-renewal:";
const RETIRED_SESSION_KEYS = ["session.renewalRuntime", "renewal.operations"];

export interface RetireSessionRenewalPorts {
  alarms: {
    getAll(): Promise<readonly { name: string }[]>;
    clear(name: string): Promise<unknown>;
  };
  session: { remove(keys: string[]): Promise<void> };
}

export const retireSessionRenewal = async (
  ports: RetireSessionRenewalPorts,
): Promise<void> => {
  const alarms = await ports.alarms.getAll();
  await Promise.all(
    alarms
      .filter((alarm) => alarm.name.startsWith(RETIRED_ALARM_PREFIX))
      .map((alarm) => ports.alarms.clear(alarm.name)),
  );
  await ports.session.remove(RETIRED_SESSION_KEYS);
};
