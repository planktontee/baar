import { Logger } from "../lang/log";
import { Optional } from "../matcher/optional";
import { ConfigHelper } from "./common";

export type Readonly<T> = {
    readonly [K in keyof T]: T[K];
};

export interface ConfigAggregator<T, U> {
    aggregate(results: T[]): U;
}

export interface ConfigRecordTransformer<R, T> {
    transform(configRecord: R): Optional<T>;
}

export interface ConfigRecordParser<R> {
    parse(line: string): Optional<R>;
}

export abstract class ConfigParser<R, T, U> {
    constructor(
        readonly logger: Logger,
        readonly configRecordParser: ConfigRecordParser<R>,
        readonly configRecordTransformer: ConfigRecordTransformer<R, T>,
        readonly configAggregator: ConfigAggregator<T, U>
    ) {}

    // Records are aggregated in the order contents are given
    public async parse(...contents: Optional<string>[]): Promise<U> {
        return this.configAggregator.aggregate(contents.flatMap(content => this.parseRecords(content)));
    }

    private parseRecords(content: Optional<string>): T[] {
        const results: T[] = [];
        if (content.isSome()) {
            const lines = content.unwrap().split("\n");
            for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
                const line = lines[lineNumber];

                const transformedRecord = this.configRecordParser
                    .parse(line)
                    .onNone(() =>
                        this.logger.debug(
                            `Skipping line ${lineNumber + 1}: '[${line}]' for config. Failed matching rules`
                        )
                    )
                    .flatMap(record =>
                        this.configRecordTransformer
                            .transform(record)
                            .onNone(() =>
                                this.logger.debug(
                                    `Skipping line ${lineNumber + 1}: '[${line}]' for config. Failed parsing object.`
                                )
                            )
                    );

                if (transformedRecord.isSome()) {
                    results.push(transformedRecord.unwrap());
                }
            }
        }
        return results;
    }
}

export async function readConfigFile<C, U>(
    that: new (data: U) => C,
    configParser: ConfigParser<any, any, U>,
    ...paths: string[]
): Promise<C> {
    return Promise.all(paths.map(path => ConfigHelper.readConfigFile(path)))
        .then(contents => configParser.parse(...contents))
        .then(partialConfig => new that(partialConfig));
}
