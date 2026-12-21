import { Suspense } from "react";

import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { listDocuments } from "@/lib/checklist";
import { CATEGORIES, isExpired, STATUSES } from "@/lib/documents";
import { MAX_DATE, MIN_DATE } from "@/lib/form";

import { addDocument, deleteDocument, updateDocument } from "./actions";

export default function DocumentsPage() {
  return (
    <PageShell width="wide" title="Documents" subtitle="Your CPNS, BUMN and general document checklist. Metadata only: scans stay on your computer.">
      <p className="text-xs text-muted-foreground">
        Track status only. Keep the files on your own computer and note the folder here.
      </p>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading documents…</p>}>
        <Checklist />
      </Suspense>
    </PageShell>
  );
}

async function Checklist() {
  const documents = await listDocuments();
  const now = new Date();

  return (
    <>
      {CATEGORIES.map((category) => {
        const rows = documents.filter((document) => document.category === category);
        if (!rows.length) return null;
        return (
          <section key={category} className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
            <h2 className="text-base font-semibold">
              {category}{" "}
              <span className="font-normal text-muted-foreground">
                {rows.filter((row) => row.status === "ready" && !isExpired(row.expiryDate, now)).length} of{" "}
                {rows.length} ready
              </span>
            </h2>
            <ul className="flex flex-col gap-2">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start gap-2 border-b pb-2">
                  {/* The key drops old field values after a save. */}
                  <form
                    key={row.updatedAt}
                    action={updateDocument.bind(null, row.id)}
                    className="flex flex-1 flex-wrap gap-2"
                  >
                    <Fields document={row} />
                    <Button type="submit" variant="outline">
                      Save
                    </Button>
                  </form>
                  {isExpired(row.expiryDate, now) && (
                    <span className="py-1 font-medium text-destructive">Expired</span>
                  )}
                  {/* Two clicks, so a row isn't lost by accident. */}
                  <details className="relative">
                    <summary className="cursor-pointer py-1" aria-label={`Delete ${row.docName}`}>Delete</summary>
                    <form
                      action={deleteDocument.bind(null, row.id)}
                      className="absolute right-0 z-10 rounded-lg border bg-card p-1 shadow"
                    >
                      <Button type="submit" variant="destructive" aria-label={`Confirm delete ${row.docName}`}>
                        Confirm
                      </Button>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Add a document</h2>
        <form action={addDocument} className="flex flex-wrap gap-2">
          <Fields />
          <Button type="submit">Add</Button>
        </form>
      </section>
    </>
  );
}

const field = "h-11 rounded-lg border bg-card px-3 text-sm md:h-9";

function Fields({ document }: { document?: Awaited<ReturnType<typeof listDocuments>>[number] }) {
  const of = document ? ` of ${document.docName}` : "";
  return (
    <>
      <input
        name="docName"
        aria-label={`Name${of}`}
        placeholder="Document name"
        required
        // `required` alone lets a name of only spaces through, which the server refuses.
        pattern=".*\S.*"
        title="Document name"
        maxLength={100}
        defaultValue={document?.docName}
        className={`${field} min-w-48 flex-1`}
      />
      <select name="category" aria-label={`Category${of}`} defaultValue={document?.category} className={field}>
        {CATEGORIES.map((category) => (
          <option key={category}>{category}</option>
        ))}
      </select>
      <select name="status" aria-label={`Status${of}`} defaultValue={document?.status} className={field}>
        {Object.entries(STATUSES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <input
        type="date"
        name="expiryDate"
        aria-label={`Expiry date${of}`}
        title="Expiry date"
        min={MIN_DATE}
        max={MAX_DATE}
        defaultValue={document?.expiryDate ?? ""}
        className={field}
      />
      <input
        name="localNote"
        aria-label={`Folder note${of}`}
        placeholder="Folder on your computer"
        maxLength={500}
        defaultValue={document?.localNote ?? ""}
        className={`${field} min-w-48 flex-1`}
      />
    </>
  );
}
