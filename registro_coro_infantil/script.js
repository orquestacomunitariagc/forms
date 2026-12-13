import {
    mountModularForm,
    createSupabaseFormRepository,
    createFormGateAdapter
} from "../assets/form-builder/index.js";
import { REGISTRO_CORO_INFANTIL_SCHEMA } from "./schema.js";

function mount() {
    mountModularForm({
        root: document.getElementById("app"),
        schema: REGISTRO_CORO_INFANTIL_SCHEMA,
        repositoryPort: createSupabaseFormRepository({ slug: REGISTRO_CORO_INFANTIL_SCHEMA.slug }),
        gatePort: createFormGateAdapter()
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
} else {
    mount();
}
