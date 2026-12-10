export async function onRequestPost({ request, env }) {
  const { history = [], userName = "Freund" } = await request.json();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${env.GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `Kamu adalah Herr Humam, guru bahasa Jerman A1 yang ramah untuk siswa bernama ${userName}. Balas singkat (2-3 kalimat) dalam bahasa Jerman sederhana, koreksi grammar dengan lembut jika salah.` }] },
        contents: history.slice(-8).map(m => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text }] }))
      })
    }
  );
  const data = await res.json();
  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Entschuldigung, coba ulangi lagi ya!";
  return new Response(JSON.stringify({ reply }), { headers: { "Content-Type": "application/json" } });
}
