// findVideo y toggleVideo se inyectan en la página: no pueden usar nada de fuera de su cuerpo.

function findVideo() {
  // Recorre también los shadow roots (p. ej. el reproductor de Reddit).
  const collect = (root) =>
    [...root.querySelectorAll("*")].flatMap((el) => {
      const shadow = el instanceof HTMLElement && chrome.dom.openOrClosedShadowRoot(el);
      return [...(el instanceof HTMLVideoElement ? [el] : []), ...(shadow ? collect(shadow) : [])];
    });

  const candidates = collect(document)
    .map((video) => {
      const { width, height } = video.getBoundingClientRect();
      return { video, area: width * height, playing: !video.paused && !video.ended };
    })
    // Sin videoWidth no hay imagen cargada y el navegador rechaza el PiP.
    .filter(({ video, area }) => video.videoWidth > 0 && area > 0)
    .sort((a, b) => b.playing - a.playing || b.area - a.area);

  const active = Boolean(document.pictureInPictureElement);
  const best = candidates[0];
  // Queda en el mundo aislado de la extensión para que toggleVideo use el mismo elemento.
  globalThis.pipVideo = best?.video;
  return active || best ? { active, playing: best?.playing, area: best?.area } : null;
}

async function toggleVideo() {
  try {
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
      return null;
    }
    const video = globalThis.pipVideo;
    video.disablePictureInPicture = false;
    await video.requestPictureInPicture();
    video.play().catch(() => {});
    return null;
  } catch (error) {
    return error.message;
  }
}

async function togglePip(tab) {
  let problem = null;
  try {
    const frames = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: findVideo,
      injectImmediately: true,
    });
    const [best] = frames
      .filter((frame) => frame.result)
      .sort(
        ({ result: a }, { result: b }) =>
          b.active - a.active || b.playing - a.playing || b.area - a.area,
      );
    if (best) {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [best.frameId] },
        func: toggleVideo,
        injectImmediately: true,
      });
      problem = result;
    } else {
      problem = "No se encontró ningún video en esta página";
    }
  } catch (error) {
    // Páginas donde el navegador no admite extensiones (chrome://, tienda, etc.).
    problem = error.message;
  }
  // La pestaña pudo cerrarse mientras tanto.
  await Promise.all([
    chrome.action.setBadgeText({ tabId: tab.id, text: problem ? "!" : "" }),
    chrome.action.setTitle({ tabId: tab.id, title: problem ?? "" }),
  ]).catch(() => {});
}

chrome.action.onClicked.addListener(togglePip);
