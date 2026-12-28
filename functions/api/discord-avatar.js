const DISCORD_API = 'https://discord.com/api/v10'

function json(data, init = {}) {
  return Response.json(data, {
    ...init,
    headers: { 'Cache-Control': 'no-store', ...init.headers },
  })
}

export async function onRequestGet({ env }) {
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_USER_ID) {
    return json({ url: null })
  }

  const response = await fetch(`${DISCORD_API}/users/${env.DISCORD_USER_ID}`, {
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
  })

  if (!response.ok) return json({ url: null })

  const user = await response.json()

  if (!user.avatar) {
    const defaultIndex = Number(BigInt(env.DISCORD_USER_ID) >> 22n) % 6
    return json({ url: `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png` })
  }

  const ext = user.avatar.startsWith('a_') ? 'gif' : 'png'
  return json({ url: `https://cdn.discordapp.com/avatars/${env.DISCORD_USER_ID}/${user.avatar}.${ext}?size=256` })
}
