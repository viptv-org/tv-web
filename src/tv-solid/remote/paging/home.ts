import type { Accessor, Setter } from "solid-js";
import type { RemoteTvApi } from "../api";
import type { Home, Row } from "../types";
import type { PageRequestOwner } from "./owner";
import { catalogList, withPage } from "../home-see-all";

export function createHomePager(options: {
  owner: PageRequestOwner; rows: Accessor<Row[]>; row: Accessor<number>; column: Accessor<number>;
  adopt: Setter<Home | undefined>; request: RemoteTvApi["discover"];
}) {
  const {owner, adopt: setHome} = options;
  async function loadHomePage() {
    const generation = owner.generation();
    const current = options.rows()[options.row()];
    const list = catalogList(current);
    if (
      !current?.next_cursor ||
      !list ||
      owner.busy() ||
      options.column() < current.cards.length - 5
    )
      return;
    owner.setBusy(true);
    try {
      const result = await options.request(
        { ...list, skip: current.next_cursor },
        owner.signal(),
      );
      if (generation !== owner.generation()) return;
      setHome((old) =>
        old
          ? {
              ...old,
              rows: old.rows.map((r) =>
                r.id === current.id && r.next_cursor === current.next_cursor ? withPage(r, result) : r),
            }
          : old,
      );
    } catch (e) {
      if (generation === owner.generation()) {
        owner.cancelFocus();
        owner.fail(e);
      }
    } finally {
      if (generation === owner.generation()) {
        owner.setBusy(false);
        owner.settleFocus();
      }
    }
  }
  return loadHomePage;
}
