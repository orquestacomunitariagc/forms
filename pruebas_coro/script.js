import {
    mountModularForm,
    createSupabaseFormRepository,
    createFormGateAdapter
} from "../assets/form-builder/index.js";
import { PRUEBAS_CORO_SCHEMA } from "./schema.js";

function mount() {
    mountModularForm({
        root: document.getElementById("app"),
        schema: PRUEBAS_CORO_SCHEMA,
        repositoryPort: createSupabaseFormRepository({ slug: PRUEBAS_CORO_SCHEMA.slug }),
        gatePort: createFormGateAdapter()
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
} else {
    mount();
}
