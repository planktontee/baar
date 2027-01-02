import { Logger, LogMe } from "../lang/log";
import { Measured } from "../lang/timer";
import { Optional } from "../matcher/optional";
import { RegexMatcher } from "../regex";
import { ConfigParser, ConfigRecordParser } from "./base";
import { NoopTransformer, partialConfigMatcher, RecordAggregator } from "./common";

class KVConfigRecordParser implements ConfigRecordParser<[string, string]> {
    private static RECORD_REGEX: RegExp = partialConfigMatcher()
        .orRegexes(/(?<paramKey>[a-zA-Z][a-zA-Z0-9-.]+[a-zA-Z0-9]) +(?<paramValue>[# a-zA-Z0-9-.]+[a-zA-Z0-9])/)
        .build();

    public parse(line: string): Optional<[string, string]> {
        return RegexMatcher.matchString(line, KVConfigRecordParser.RECORD_REGEX, "paramKey", "paramValue").apply(
            match => {
                const { paramKey, paramValue } = match.groups!;
                return [paramKey, paramValue];
            }
        );
    }
}

export class KVConfigParser extends ConfigParser<[string, string], [string, string], Readonly<Record<string, string>>> {
    public static logger: Logger = Logger.get(this);

    constructor() {
        super(KVConfigParser.logger, new KVConfigRecordParser(), new NoopTransformer(), new RecordAggregator());
    }

    @Measured(KVConfigParser.logger.debug)
    public async parse(...contents: Optional<string>[]): Promise<Readonly<Record<string, string>>> {
        return super.parse(...contents);
    }
}

export const POWER_MENU_SYSTEMD: string = "systemctl";
export const POWER_MENU_LOGINCTL: string = "loginctl";

class DefaultKVConfigValues {
    public static readonly TASKBAR_MAX_LENGTH = 20;
    public static readonly COMPACT_MODE = false;
    public static readonly COMPACT_WORKSPACES = false;
    public static readonly SHOW_POWER = false;
    public static readonly POWER_MANAGER = POWER_MENU_LOGINCTL;
}

@LogMe(KVConfig.logger.debug)
export class KVConfig {
    private static logger = Logger.get(KVConfig);

    public readonly taskbarMaxLength: number = DefaultKVConfigValues.TASKBAR_MAX_LENGTH;
    public readonly compactMode: boolean = DefaultKVConfigValues.COMPACT_MODE;
    public readonly compactWorkspaces: boolean = DefaultKVConfigValues.COMPACT_WORKSPACES;
    public readonly showPower: boolean = DefaultKVConfigValues.SHOW_POWER;
    public readonly powerManager: string = DefaultKVConfigValues.POWER_MANAGER;

    private parseType<T extends string | number | boolean>(key: string, value?: T, defaultValue?: T): T | undefined {
        if (value === "false") {
            return false as T;
        }
        if (value === "true") {
            return true as T;
        }
        if (typeof defaultValue === "number") {
            const parsed = Number(value);
            return (Number.isNaN(parsed) ? defaultValue : parsed) as T;
        } else {
            if (key === "powerManager") {
                if (value !== POWER_MENU_SYSTEMD && value !== POWER_MENU_LOGINCTL) {
                    KVConfig.logger.warn(`Invalid powerManager ${value}, using default ${defaultValue}`);
                    return defaultValue as T;
                }
                return value as T;
            } else return value as T;
        }
    }

    constructor(data: Readonly<Partial<KVConfig>>) {
        Object.keys(data).forEach(key => {
            if (key in this) {
                const defaultValue = (this as any)[key];
                const value = data[key as keyof KVConfig] as string | undefined;
                (this as any)[key] = this.parseType(key, value, defaultValue);
            }
        });

        // When not set explicitly, compactWorkspaces follows compactMode
        if (!("compactWorkspaces" in data)) {
            this.compactWorkspaces = this.compactMode;
        }

        Object.freeze(this);
    }
}

export function toCss<T extends Readonly<KVConfig>>(configOp: Optional<T>): string {
    return configOp
        .apply(config =>
            Object.getOwnPropertyNames(config)
                .map(key => `\$${key}: ${(config as any)[key]};`)
                .join("\n")
        )
        .getOr("");
}
