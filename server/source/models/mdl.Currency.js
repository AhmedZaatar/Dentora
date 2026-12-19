import { mdlCurrency } from "../../../constants/modelNames.js";
import {
	Currency_Code,
	Currency_NameAr,
	Currency_Symbol,
	Currency_ExchangeRateToUsd,
	Currency_IsBase,
	Currency_IsActive,
} from "../../../constants/FieldsName.js";

const defineCurrency = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlCurrency,
		{
			[Currency_Code]: { type: DataTypes.STRING(10), primaryKey: true },
			[Currency_NameAr]: { type: DataTypes.STRING(80), allowNull: false },
			[Currency_Symbol]: { type: DataTypes.STRING(15), allowNull: false },
			[Currency_ExchangeRateToUsd]: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
			[Currency_IsBase]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
			[Currency_IsActive]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
		},
		{
			tableName: "currencies",
			timestamps: true,
			createdAt: false,
			updatedAt: "updated_at",
		},
	);

	const defineRelation = () => {};

	return [mdlCurrency, model, defineRelation];
};

export default defineCurrency;
