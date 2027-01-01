import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import { extensionFor, isUnlimitedDiagnosisEmail, koreanDay, validateDiagnosisRequest, validatePublicHttpsUrl, isNaverStoreUrl } from "@/lib/diagnosis-request";
import { normalizeNaverUrl } from "@/lib/naver-collection";
import { collectNaverJob, naverWorkerOnline } from "@/lib/naver-process";
import { supabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const input = validateDiagnosisRequest(await request.json());
    const productUrl = await validatePublicHttpsUrl(input.productUrl);
    const naverUrl = productUrl && isNaverStoreUrl(productUrl) ? normalizeNaverUrl(productUrl) : null;
    const supabase = supabaseAdmin();
    const serverLease = naverUrl && process.env.APIFY_API_TOKEN ? randomUUID() : null;
    if (naverUrl && !serverLease && !await naverWorkerOnline(supabase)) {
      return NextResponse.json({ error: "현재 스마트스토어 자동 수집이 일시적으로 중단되었습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
    }
    const unlimited = isUnlimitedDiagnosisEmail(input.email);
    if (!unlimited) {
      const { error: limitError } = await supabase.from("diagnosis_daily_limits").insert({ email: input.email, day: koreanDay() });
      if (limitError) {
        if (limitError.code === "23505") return NextResponse.json({ error: "이 이메일은 오늘 이미 무료 진단을 사용했습니다." }, { status: 429 });
        throw limitError;
      }
    }
    const accessToken = randomUUID();
    const inputPaths = input.files.map((file, index) => `${accessToken}/${String(index + 1).padStart(2, "0")}.${extensionFor(file.type)}`);
    const { data: created, error } = await supabase.from("diagnoses").insert({
      access_token: accessToken,
      email: input.email,
      name: input.name,
      product_url: naverUrl ?? productUrl,
      collect_deadline: naverUrl ? new Date(Date.now() + 30 * 60_000).toISOString() : null,
      // 서버가 수집하는 동안 운영자 Chrome이 같은 작업을 가져가지 않게 한다.
      ...(serverLease ? { collect_lease: serverLease, collect_lease_until: new Date(Date.now() + 3 * 60_000).toISOString() } : {}),
      input_paths: inputPaths,
      status: naverUrl ? "collecting" : inputPaths.length ? "uploading" : "ready",
    }).select("id").single();
    if (error) {
      if (!unlimited) await supabase.from("diagnosis_daily_limits").delete().eq("email", input.email).eq("day", koreanDay());
      throw error;
    }
    const uploads = await Promise.all(inputPaths.map(async (path) => {
      const { data, error: uploadError } = await supabase.storage.from("diagnosis-inputs").createSignedUploadUrl(path);
      if (uploadError || !data) throw uploadError ?? new Error("업로드를 준비하지 못했습니다.");
      return data.signedUrl;
    }));
    if (serverLease && naverUrl) after(() => collectNaverJob(created.id, serverLease, naverUrl, input.email));
    return NextResponse.json({ accessToken, uploads, queued: Boolean(naverUrl) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "신청을 처리하지 못했습니다.";
    const status = /이메일|이름|이미지|제품 URL|공개 HTTPS|잘못된 요청/.test(message) ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? "신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." : message }, { status });
  }
}
