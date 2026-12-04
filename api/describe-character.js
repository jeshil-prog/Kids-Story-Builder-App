export const config = { maxDuration: 30 }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { photoBase64, mimeType, name, age, role } = req.body
  if (!photoBase64) return res.status(400).json({ error: 'No photo provided' })

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 300,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mimeType || 'image/jpeg',
                data: photoBase64
              }
            },
            {
              type: 'text',
              text: `A family is adding a character to their personalised storybook app. The character is called "${(name || 'the character').slice(0, 60)}"${age ? `, age ${String(age).slice(0, 10)}` : ''}${role ? `, role: ${String(role).slice(0, 60)}` : ''}. This photo shows what the character looks like. The character may be a child, an adult, a pet, or a toy, doll or figure. Describe the main subject of the photo so an illustrator can draw the same character again and again in many pictures.

Rules:
- Describe exactly what is visible, whatever the subject is. The name is only what the family calls it, so never say the name or age does not match the photo, and never refuse, comment on the photo or add a warning.
- For a person: hair colour and style, eye colour, skin tone, face shape, build, and any distinguishing features.
- For a pet or animal: the kind of animal, breed look, size, coat colours and markings, ears, eyes, nose, tail and anything distinctive.
- For a toy, doll or figure: describe the character itself, including its face, hair, colours, outfit, hat and materials, and its pose. Do not describe the room or the surface it sits on.
- Ignore the background and any other people or objects.
- Be specific and detailed, in 3 to 5 sentences, written as plain text with no headings, no bullet points and no asterisks. Start straight with the description, for example: "A boy with short spiky light brown hair, bright blue eyes, fair skin with rosy cheeks, a wide smile with a gap in his front teeth, and a sturdy build."`
            }
          ]
        }]
      })
    })

    if (!response.ok) {
      const err = await response.text()
      console.error('Claude vision error:', err)
      return res.status(500).json({ error: 'Could not analyse photo' })
    }

    const data = await response.json()
    // Plain text only: no markdown marks leaking into the saved description.
    const description = data.content[0].text.replace(/[*_#`]/g, '').trim()
    res.status(200).json({ description })
  } catch (err) {
    console.error('Describe character error:', err)
    res.status(500).json({ error: err.message })
  }
}
