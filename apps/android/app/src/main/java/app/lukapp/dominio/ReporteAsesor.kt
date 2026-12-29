package app.lukapp.dominio

/** Por qué se reporta una respuesta de Luki. Las mismas claves que src/lib/reporteAsesor.ts: el servidor rechaza otras. */
enum class MotivoReporte(val clave: String, val etiqueta: String) {
    CIFRAS("cifras", "🔢 Cifras equivocadas"),
    NO_RESPONDE("no_responde", "🤔 No respondió lo que pregunté"),
    OFENSIVA("ofensiva", "🚫 Ofensiva o inapropiada"),
    OTRO("otro", "💬 Otra cosa"),
}

enum class EstadoReporte { ENVIANDO, ENVIADO, FALLO }
