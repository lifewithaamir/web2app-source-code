import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { requestSequenceGeneratorTable } from "@workspace/db/schema";
import { formatRequestSequenceId } from "./request-id-format";

export async function generateNextID(): Promise<string> {
  await db
    .insert(requestSequenceGeneratorTable)
    .values({ id: 1, nextValue: "1" })
    .onConflictDoNothing();

  return db.transaction(async (tx) => {
    const [state] = await tx
      .select({ nextValue: requestSequenceGeneratorTable.nextValue })
      .from(requestSequenceGeneratorTable)
      .where(eq(requestSequenceGeneratorTable.id, 1))
      .for("update");
    if (!state || !/^[1-9]\d*$/.test(state.nextValue)) {
      throw new Error("The request sequence generator is missing or invalid.");
    }

    const currentValue = BigInt(state.nextValue);
    await tx
      .update(requestSequenceGeneratorTable)
      .set({ nextValue: (currentValue + 1n).toString() })
      .where(eq(requestSequenceGeneratorTable.id, 1));
    return formatRequestSequenceId(currentValue);
  });
}
