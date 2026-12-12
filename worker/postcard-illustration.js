const prompt = `첨부한 사진을 활용해 순백색 배경 위에 사진 속 인물과 주요 소품을 흑백 만화 일러스트로 재현해줘.
[핵심 그림체] 굵고 매끄러운 검정 윤곽선, 깔끔한 흰색 면, 최소한의 검정 그림자만 사용하는 미니멀한 2D 패션 코믹 스타일. 복잡한 펜 터치, 촘촘한 해칭, 사실적인 명암, 회색 그라데이션은 절대 사용하지 마. 단순하지만 세련된 스트릿 패션 브랜드의 잉크 드로잉처럼 표현해줘.
[원본 유지] 인물 수, 얼굴 특징, 헤어스타일, 표정, 의상, 포즈, 손동작, 소품, 인물 간 위치 관계를 원본과 최대한 동일하게 유지해줘. 인물이나 소품을 추가하거나 임의로 바꾸지 마.
[레이아웃] 일러스트는 원본 사진과 동일한 인물 배열과 동작을 유지하되, 배경 건물과 풍경은 모두 제거해줘.
금지: 사실적인 극화체, 세밀한 크로스해칭, 연필 스케치, 복잡한 음영, 회색 톤, 3D 렌더링, 애니메이션 채색, 배경 일러스트, 불필요한 장식, 텍스트, 로고, 워터마크. 래스터 이미지를 삽입하지 말고 인물과 소품을 벡터 도형과 경로로 표현해줘.`;

export async function generateIllustration(body, env) {
  if (!env.GEMINI_API_KEY)
    return Response.json({ error: "서버에 Gemini API 키가 설정되지 않았습니다." }, { status: 503 });
  if (typeof body?.photo !== "string" || body.photo.length > 4000000 || !body.photo.startsWith("/9j/")) {
    return Response.json({ error: "지원하지 않는 사진입니다." }, { status: 400 });
  }
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model: "gemini-nano-banana-3",
        store: false,
        input: [
          { type: "image", mime_type: "image/jpeg", data: body.photo },
          { type: "text", text: prompt },
        ],
        response_modalities: ["text", "image"],
        generation_config: { image_config: { task: "svg_layering" } },
        response_format: { type: "image", aspect_ratio: body.portrait ? "2:3" : "3:2" },
      }),
      signal: AbortSignal.timeout(300000),
    });
    if (response.status === 429) {
      return Response.json(
        { error: "Gemini 이미지 생성 한도가 없습니다. 프로젝트의 결제 설정과 남은 할당량을 확인해 주세요." },
        { status: 429 },
      );
    }
    if (response.ok) {
      const result = await response.json();
      const svg = result.steps
        ?.filter((step) => step.type === "model_output")
        .flatMap((step) => step.content || [])
        .find((item) => item.type === "image" && item.mime_type === "image/svg+xml" && item.data);
      if (svg) return Response.json({ svg: svg.data });
    }
    console.warn("Gemini postcard generation did not return SVG:", response.status);
  } catch {
    console.warn("Gemini postcard generation request failed");
  }
  return Response.json({ error: "Gemini에서 SVG를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
}
