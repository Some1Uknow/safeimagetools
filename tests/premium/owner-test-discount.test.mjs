import {test} from 'node:test';import assert from 'node:assert/strict';
import {readOwnerTestDiscount,ownerDiscountForCheckout,isApprovedSubscriptionPrice} from '../../api/_lib/owner-test-discount.ts';
const config={userId:'owner',code:'OWNERZERO',discountId:'dsc_owner'};
test('owner coupon configuration rejects malformed or wildcard input',()=>{
 assert.equal(readOwnerTestDiscount(undefined),undefined);
 assert.deepEqual(readOwnerTestDiscount(JSON.stringify(config)),config);
 for(const value of ['null','[]','{}',JSON.stringify({...config,userId:'*'}),JSON.stringify({...config,extra:true})])assert.throws(()=>readOwnerTestDiscount(value));
});
test('coupon never reaches other accounts or annual checkout',()=>{
 assert.deepEqual(ownerDiscountForCheckout(config,'owner','monthly'),{discount_code:'OWNERZERO'});
 for(const [u,p] of [['other','monthly'],['owner','yearly']])assert.deepEqual(ownerDiscountForCheckout(config,u,p),{});
});
test('standard prices remain valid and discounted prices fail closed except approved zero monthly',()=>{
 for(const [p,a] of [['monthly',199],['yearly',1999]])assert.equal(isApprovedSubscriptionPrice({recurring_pre_tax_amount:a},p,'other',config),true);
 const sub={recurring_pre_tax_amount:0,discount_id:'dsc_owner'};
 assert.equal(isApprovedSubscriptionPrice(sub,'monthly','owner',config),true);
 assert.equal(isApprovedSubscriptionPrice({...sub,discounts:[{discount_id:'dsc_owner'}]},'monthly','owner',config),true);
 for(const [s,p,u,c] of [[sub,'monthly','other',config],[sub,'yearly','owner',config],[sub,'monthly','owner',undefined],[{...sub,discount_id:'dsc_other'},'monthly','owner',config],[{...sub,recurring_pre_tax_amount:1},'monthly','owner',config],[{...sub,discounts:[{discount_id:'dsc_owner'},{discount_id:'dsc_other'}]},'monthly','owner',config]])assert.equal(isApprovedSubscriptionPrice(s,p,u,c),false);
});
