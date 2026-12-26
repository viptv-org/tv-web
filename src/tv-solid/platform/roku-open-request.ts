import type { OpenPlayerRequest } from "../../../vendor/video/src/types";

export interface RokuOpenPlayerRequest extends OpenPlayerRequest {
  audioChannels?: number;
}
