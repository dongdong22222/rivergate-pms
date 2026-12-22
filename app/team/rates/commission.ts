// Planning assumption: fee is charged on the customer-visible public price.
export const EXPECTED_PAYOUT_BP=8000;
export function expectedNet(publicPrice:number,payoutBp=EXPECTED_PAYOUT_BP):number{
 return Math.floor(publicPrice*payoutBp/10000);
}
export function publicForNet(net:number,payoutBp=EXPECTED_PAYOUT_BP):number{
 return Math.ceil(net*10000/payoutBp);
}
