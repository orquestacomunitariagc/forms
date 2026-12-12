import {
    mountModularForm,
    createSupabaseFormRepository,
    createFormGateAdapter
} from "../assets/form-builder/index.js";
import { MI_FORMULARIO_TEST_SCHEMA } from "./schema.js";

function mount() {
    mountModularForm({
        root: document.getElementById("app"),
        schema: MI_FORMULARIO_TEST_SCHEMA,
        repositoryPort: createSupabaseFormRepository(),
        gatePort: createFormGateAdapter()
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
} else {
    mount();
}
