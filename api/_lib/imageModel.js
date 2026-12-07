// Picks the image model used to EDIT a photo. OpenAI retires and renames image
// models, and naming one that is not available to this account fails every time
// ("The model ... does not exist"). So the model is chosen from the list this
// account can actually use, and remembered for the life of the server.
//
// To force a particular model, set OPENAI_IMAGE_EDIT_MODEL in Vercel.

// Some image models take an "input_fidelity" setting (hold on tightly to the detail
// of the supplied photo) and some refuse it with a 400 error. Newer gpt-image-2 models
// reject it. So it is only sent to models that accept it, and if a model turns out to
// reject it anyway, the call is repeated without it and that model is remembered.
const NO_FIDELITY = new Set()

const PREFERRED = ['gpt-image-1.5', 'gpt-image-2', 'gpt-image-2-2026-04-21', 'gpt-image-1']
let cached = null

export async function getImageEditModel(openai) {
  if (process.env.OPENAI_IMAGE_EDIT_MODEL) return process.env.OPENAI_IMAGE_EDIT_MODEL
  if (cached) return cached

  const ids = []
  for await (const m of openai.models.list()) ids.push(m.id)

  // The "mini" model cannot hold on to the details of a supplied photo, so it is never used.
  const usable = ids.filter((id) => /^gpt-image/.test(id) && !/mini/.test(id))
  const pick = PREFERRED.find((id) => usable.includes(id)) || usable.sort().pop()
  if (!pick) {
    const seen = ids.filter((id) => /image/.test(id)).join(', ') || 'none'
    throw new Error(`No GPT image model is available to this OpenAI key. Image models seen: ${seen}`)
  }
  console.log('Photo edit model chosen:', pick, '| image models on this account:', ids.filter((id) => /image/.test(id)).join(', '))
  cached = pick
  return pick
}

// Edits a photo with the chosen model. Pass everything except "model" and
// "input_fidelity", which are handled here.
export async function editWithModel(openai, params) {
  const model = await getImageEditModel(openai)
  const send = (withFidelity) => openai.images.edit({ ...params, model, ...(withFidelity ? { input_fidelity: 'high' } : {}) })
  const wantFidelity = !NO_FIDELITY.has(model) && !/^gpt-image-2/.test(model)
  try {
    return await send(wantFidelity)
  } catch (err) {
    if (wantFidelity && err?.param === 'input_fidelity') {
      NO_FIDELITY.add(model)
      console.log('Model does not take input_fidelity, trying again without it:', model)
      return await send(false)
    }
    throw err
  }
}
