/** Chave do "ocultar valores" (olho do Início) no localStorage. */
export const HIDE_KEY = "prumo:hide-values";

/** Script que roda antes da pintura: aplica "valores ocultos" sem piscar o valor real. */
export const HIDE_VALUES_SCRIPT = `try{if(localStorage.getItem("${HIDE_KEY}")==="1")document.documentElement.setAttribute("data-hide-values","")}catch(e){}`;
