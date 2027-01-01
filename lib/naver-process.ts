import { diagnoseImageBuffers, DiagnosisInputError } from "@/lib/diagnosis";
import { isUnlimitedDiagnosisEmail, koreanDay } from "@/lib/diagnosis-request";
import { collectNaverWithApify } from "@/lib/naver-apify";
import { fetchDetailImage, type DetailItem } from "@/lib/naver-collection";
import { supabaseAdmin } from "@/lib/supabase";
import { deliverDiagnosisEmail } from "@/lib/diagnosis-email";

const WORKER_TIMEOUT_MS = 3 * 60_000;

export async function naverWorkerOnline(db: ReturnType<typeof supabaseAdmin>) {
  const { data } = await db.from("naver_worker_state").select("last_seen_at").eq("worker_id", "primary").maybeSingle();
  return Boolean(data && Date.now() - Date.parse(data.last_seen_at) <= WORKER_TIMEOUT_MS);
}

/** Collects on the server; on failure the job is released to the operator Chrome worker if it is online. */
export async function collectNaverJob(id: string, lease: string, productUrl: string, email: string) {
  const db = supabaseAdmin();
  try {
    const items = await collectNaverWithApify(productUrl);
    const { data, error } = await db.from("diagnoses").update({ collected_items: items, collect_lease: null, collect_lease_until: null }).eq("id", id).eq("status", "collecting").eq("collect_lease", lease).is("collected_items", null).select("id");
    if (error) throw error;
    if (!data?.length) return;
  } catch (error) {
    console.error("Naver server collection failed", error instanceof Error ? error.message : "unknown");
    const online = await naverWorkerOnline(db);
    const { data } = await db.from("diagnoses").update({ collect_lease: null, collect_lease_until: null, ...(online ? {} : { status: "failed", error_message: "naver_collection_failed" }) }).eq("id", id).eq("status", "collecting").eq("collect_lease", lease).select("id");
    if (!online && data?.length && !isUnlimitedDiagnosisEmail(email)) await db.from("diagnosis_daily_limits").delete().eq("email", email).eq("day", koreanDay());
    return;
  }
  await processNaverJob(id);
}

export async function processNaverJob(id: string) {
  const db = supabaseAdmin();
  const { data: locked, error: lockError } = await db.from("diagnoses").update({ status: "processing", processing_started_at: new Date().toISOString() }).eq("id", id).eq("status", "collecting").not("collected_items", "is", null).select("id,access_token,email,product_url,collected_items,input_paths,email_sent_at").maybeSingle();
  if (lockError || !locked) return;
  try {
    const items = locked.collected_items as DetailItem[];
    const images: Buffer[] = [];
    const ordered: Array<{ type: "text"; text: string } | { type: "image"; index: number; link?: string | null }> = [];
    for (let at = 0; at < items.length; at += 10) {
      const batch = items.slice(at, at + 10);
      const loaded = await Promise.all(batch.map((item) => item.type === "image" ? fetchDetailImage(item.url).catch(() => null) : null));
      batch.forEach((item, offset) => {
        const image = loaded[offset];
        if (item.type === "text") ordered.push(item);
        else if (image) { images.push(image); ordered.push({ type: "image", index: images.length - 1, link: item.link }); }
        else ordered.push({ type: "text", text: "[상세 이미지 로드 실패]" });
      });
    }
    for (const path of locked.input_paths ?? []) {
      const { data, error } = await db.storage.from("diagnosis-inputs").download(path);
      if (error || !data) throw new Error("업로드 이미지를 읽지 못했습니다.");
      images.push(Buffer.from(await data.arrayBuffer()));
      ordered.push({ type: "image", index: images.length - 1 });
    }
    const report = await diagnoseImageBuffers(images, locked.product_url, ordered);
    const { error } = await db.from("diagnoses").update({ status: "complete", report, completed_at: new Date().toISOString() }).eq("id", id).eq("status", "processing");
    if (error) throw error;
    await deliverDiagnosisEmail(db, locked, locked.access_token);
  } catch (error) {
    console.error("Naver diagnosis failed", error instanceof Error ? error.message : "unknown");
    await db.from("diagnoses").update({ status: "failed", error_message: error instanceof DiagnosisInputError ? "diagnosis_input_invalid" : "processing_failed" }).eq("id", id).eq("status", "processing");
    if (error instanceof DiagnosisInputError && !isUnlimitedDiagnosisEmail(locked.email)) await db.from("diagnosis_daily_limits").delete().eq("email", locked.email).eq("day", koreanDay());
  }
}
