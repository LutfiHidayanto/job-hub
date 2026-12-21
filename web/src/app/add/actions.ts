"use server";

import { redirect } from "next/navigation";

import { parseQuickAddForm } from "@/lib/quick-add";
import { saveJob } from "@/lib/save-job";
import { requireSession } from "@/lib/session";

export async function addJob(data: FormData): Promise<void> {
  await requireSession();
  redirect(`/board/${await saveJob(parseQuickAddForm(data))}`);
}
