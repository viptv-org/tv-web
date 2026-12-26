// Auto-generated TypeScript declarations for XML component import.
// DO NOT EDIT — this file is regenerated during build.
//
// Source component: ViptvVideoEvidence
// Extends: Group

import type { IGroupProps } from "@roku-sdk/components";
import type { TypedXmlComponent } from "@roku-sdk/interfaces";

interface ViptvVideoEvidenceFields {
    target: import("@roku-sdk/interfaces").DomNode;
    sample: number;
    evidence: Record<string, unknown>;
}

export interface IViptvVideoEvidenceProps extends IGroupProps, Partial<ViptvVideoEvidenceFields> {}

declare const _default: TypedXmlComponent<"ViptvVideoEvidence", ViptvVideoEvidenceFields>;
export default _default;

declare module "@roku-sdk/solid" {
    namespace JSX {
        interface IntrinsicElements {
            viptvVideoEvidence: IViptvVideoEvidenceProps;
        }
    }
}

declare module "@roku-sdk/solid/jsx-runtime" {
    namespace JSX {
        interface IntrinsicElements {
            viptvVideoEvidence: IViptvVideoEvidenceProps;
        }
    }
}

declare module "solid-js" {
    namespace JSX {
        interface IntrinsicElements {
            viptvVideoEvidence: IViptvVideoEvidenceProps;
        }
    }
}
