import React, { useEffect } from "react"
import { hydrateRoot } from "react-dom/client"
import { CASES } from "./consumer-hydration-dates.mjs"
import "./styles/app.css"

const params = new URLSearchParams(location.search)
const spec = CASES.find((c) => c.name === params.get("case"))
window.__recoverable = []
function Probe() {
  useEffect(() => { window.__hydrated = true }, [])
  return spec.make(params.get("iso"))
}
hydrateRoot(document.getElementById("root"), React.createElement(Probe), {
  onRecoverableError: (error) => window.__recoverable.push(String(error)),
})
