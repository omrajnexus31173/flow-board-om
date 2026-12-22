// Vercel Function entry for the Flow Board API. It loads the compiled backend from BE/dist.
// Build order (see vercel.json): FE build -> BE build. All /api/* requests are rewritten here.
import handler from "../BE/dist/vercel.js";

export default handler;
