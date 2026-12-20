import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { Button } from "@/components/ui/button";
import type { SearchParams } from "@/lib/feed";
import { fetchPage } from "@/lib/fetch-page";
import { MAX_DATE, MIN_DATE } from "@/lib/form";
import { parseJobPage, type JobDraft } from "@/lib/job-page";
import { TRACKS } from "@/lib/quick-add";
import { requireSession } from "@/lib/session";

import { addJob } from "./actions";

export default function AddPage({ searchParams }: PageProps<"/add">) {
  return (
    <main className="flex w-full max-w-2xl flex-col gap-4 p-4">
      <Nav />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Reading the page…</p>}>
        <QuickAdd searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const field = "h-8 rounded-md border bg-background px-2 text-sm";
const EMPTY: JobDraft = {
  title: "",
  company: "",
  location: "",
  remote: false,
  salaryRaw: "",
  postedAt: "",
  deadline: "",
  description: "",
};

async function QuickAdd({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { url } = await searchParams;
  await requireSession();
  const address = typeof url === "string" ? url.trim() : "";

  let draft = EMPTY;
  let problem = "";
  if (address) {
    try {
      draft = parseJobPage(await fetchPage(address));
      if (!draft.company) problem = "Some details are missing from that page.";
    } catch (error) {
      problem = `Couldn't read that page (${error instanceof Error ? error.message : "unknown error"}).`;
    }
  }

  return (
    <>
      <form key={address} action="/add" className="flex gap-2">
        <input
          name="url"
          type="url"
          required
          aria-label="Listing address"
          placeholder="https://…"
          defaultValue={address}
          className={`${field} flex-1`}
        />
        <Button type="submit" variant="outline">
          Fetch
        </Button>
      </form>

      {address && (
        <form key={`job ${address}`} action={addJob} className="flex flex-col gap-3 text-sm">
          {problem && <p role="alert">{problem} Fill in the rest by hand.</p>}
          <input type="hidden" name="url" value={address} />
          <input type="hidden" name="postedAt" value={draft.postedAt} />
          <Text name="title" label="Title" value={draft.title} required />
          <Text name="company" label="Company" value={draft.company} required />
          <label className="flex flex-col gap-1">
            Track
            {/* Left open unless the page says remote: the track decides what counts as a duplicate. */}
            <select name="track" required defaultValue={draft.remote ? "remote" : ""} className={field}>
              <option value="" disabled>
                Choose a track
              </option>
              {TRACKS.map((track) => (
                <option key={track.value} value={track.value}>
                  {track.label}
                </option>
              ))}
            </select>
          </label>
          <Text name="location" label="Location" value={draft.location} />
          <Text name="salaryRaw" label="Salary" value={draft.salaryRaw} />
          <label className="flex flex-col gap-1">
            Deadline
            <input
              type="date"
              name="deadline"
              min={MIN_DATE}
              max={MAX_DATE}
              defaultValue={draft.deadline}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1">
            Description
            <textarea
              name="description"
              rows={5}
              maxLength={500}
              defaultValue={draft.description}
              className="rounded-md border bg-background px-2 py-1"
            />
          </label>
          <Button type="submit" className="self-start">
            Save to tracker
          </Button>
        </form>
      )}
    </>
  );
}

function Text(props: { name: string; label: string; value: string; required?: boolean }) {
  return (
    <label className="flex flex-col gap-1">
      {props.label}
      <input
        name={props.name}
        required={props.required}
        // `required` alone lets only spaces through, which the server refuses.
        pattern={props.required ? ".*\\S.*" : undefined}
        maxLength={200}
        defaultValue={props.value}
        className={field}
      />
    </label>
  );
}
