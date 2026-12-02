const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

export default async (request) => {
  if (request.method === "GET") {
    return json({ ready: Boolean(process.env.OPENAI_API_KEY) });
  }
  if (request.method !== "POST") return json({ error: "Método no permitido." }, 405);
  if (!process.env.OPENAI_API_KEY) return json({ error: "Falta configurar OPENAI_API_KEY en Netlify." }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Solicitud JSON no válida." }, 400); }
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const images = Array.isArray(body.images) ? body.images : [];
  if (!prompt || prompt.length > 24000) return json({ error: "El texto de análisis está vacío o es demasiado largo." }, 400);
  if (images.length > 6) return json({ error: "Sube un máximo de 6 imágenes por análisis." }, 400);
  if (images.some(x => typeof x !== "string" || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(x) || x.length > 4_000_000)) {
    return json({ error: "Una imagen no es válida o supera el tamaño permitido." }, 400);
  }

  const content = [{ type: "input_text", text: prompt }, ...images.map(image_url => ({ type: "input_image", image_url, detail: "high" }))];
  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6.1-terra",
        store: false,
        input: [{ role: "user", content }],
        text: { format: { type: "json_object" } },
        max_output_tokens: 7000
      })
    });
    const result = await upstream.json();
    if (!upstream.ok) {
      const message = result?.error?.message || "El proveedor de IA no pudo completar el análisis.";
      return json({ error: message }, upstream.status >= 500 ? 502 : upstream.status);
    }
    const output = (result.output || []).flatMap(item => item.content || []).find(item => item.type === "output_text")?.text;
    if (!output) return json({ error: "La IA no devolvió contenido. Inténtalo de nuevo." }, 502);
    try { return json(JSON.parse(output)); }
    catch { return json({ error: "La respuesta de IA no llegó en el formato esperado. Inténtalo otra vez." }, 502); }
  } catch (error) {
    return json({ error: "No se pudo conectar con el servicio de análisis." }, 502);
  }
};

export const config = { path: "/.netlify/functions/ai" };
