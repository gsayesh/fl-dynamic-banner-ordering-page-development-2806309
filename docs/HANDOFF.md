# Looking after your price tables

Everything below happens in the admin panel at `https://yoursite.com/banner-order/admin/`. Nothing needs code. Changes apply to the ordering page the moment you press **Save changes**. Orders already placed never change: each one keeps its own copy of the price as charged.

## Change a price

1. **Materials & rates**.
2. Type the new price per square metre in the row.
3. Look at **Price check** on the right. It already shows what a 300 x 100 cm banner will cost with the new number. Change the test size if you like.
4. **Save changes**.

## Add a material

1. **Materials & rates → Add material**.
2. Name, a short description for customers, price per m².
3. **Max size** only if this material is narrower than your general limits (for example a 150 cm roll). Leave it empty otherwise.
4. **Look** decides how the preview draws it: gloss, matte, mesh or fabric.
5. Use the arrows to set where it appears in the list. **Save changes**.

To retire a material without losing it, switch **Active** off.

## Switch on eyelets

Eyelets are already in **Finishing options**, switched off.

1. **Finishing options**, row *Eyelets*.
2. Check the amount (per eyelet) and the spacing ("One every 50 cm").
3. Switch **Active** on. **Save changes**.

Customers now see the option, the preview draws the eyelets, and the price counts them: one in each corner and enough along each edge that no gap is wider than the spacing. A 300 x 100 cm banner at 50 cm spacing has 16.

## Add any other finishing option

**Finishing options → Add finishing option.** The two choices that matter:

| Charged | Applied to | Typical use | What a 300 x 100 cm banner is charged |
|---|---|---|---|
| Per metre | All four edges | Hems, welded edges, webbing | 8 m x amount |
| Per metre | Top and bottom | Pole pockets | 6 m x amount |
| Per metre | Top only | A single pole pocket, a keder strip | 3 m x amount |
| Per piece | All four edges, one every N cm | Eyelets | 16 x amount at 50 cm |
| Per piece | Corners only | Corner reinforcements, D-rings | 4 x amount |
| Per m² | (not used) | Lamination, double-sided print | 3 m² x amount |
| Flat fee | (not used) | Wind slits, express handling | amount |

**Drawn as** picks how the preview shows it. **Pre-selected** ticks it for the customer by default. An amount of 0 shows as "Included".

## Change the size limits

**Size limits.** Minimum and maximum width and height in centimetres. Anything outside is stopped on the page with a message, and refused again by the server. On the same screen: the size the page opens with, the quick-pick sizes, the units customers can switch between and the largest quantity per order.

## Change the artwork rules

**Artwork rules.** Largest file in MB, files per order, accepted formats for finished artwork, accepted formats for guidelines and reference files, and the resolution below which the customer is warned (a warning only). The guidelines text is shown to customers under the upload box, one point per line.

## Work through orders

**Orders** lists every order, newest first. Click a row for the full price breakdown, the customer's notes and the files. Click a file to download it. Use the status menu to move an order from *New* through *Confirmed* and *In production* to *Completed*.

For each image the panel shows its pixel size and the resolution it will have at the ordered print size, so you can spot weak artwork before it reaches the printer.

## Other settings

**Store settings**: shop name, page heading and intro line, accent colour, currency symbol and position, minimum order value, the address new orders are emailed to, and the note shown at checkout.

## Good habits

- Use **Price check** before saving a change to rates or finishing.
- Switch things **off** instead of deleting them if you may want them back.
- Back up the `bnr_` tables and `storage/uploads` together with the rest of your site.
- Change your admin password from the bottom of the sidebar (**Password**).

## Hand-off session (about 30 minutes, after award)

1. Sign in, tour of the six screens (5 min).
2. You change a rate, add a material and switch eyelets on while I watch (10 min).
3. A test order from your phone, then find it in Orders and download the artwork (5 min).
4. Size limits and artwork rules with your real numbers (5 min).
5. Questions, and where backups and the error log live (5 min).
