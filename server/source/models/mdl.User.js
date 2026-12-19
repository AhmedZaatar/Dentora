import { mdlClinic, mdlUser } from "../../../constants/modelNames.js";
import {
	User_ID,
	User_FullName,
	User_Username,
	User_PasswordHash,
	User_Phone,
	User_Role,
	User_DefaultClinicID,
	User_IsActive,
} from "../../../constants/FieldsName.js";
import { allRoles_User } from "../../../constants/user.js";

const defineUser = (sequelize, DataTypes) => {
	const model = sequelize.define(
		mdlUser,
		{
			[User_ID]: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
			[User_FullName]: { type: DataTypes.STRING(120), allowNull: false },
			[User_Username]: { type: DataTypes.STRING(60), allowNull: false },
			[User_PasswordHash]: { type: DataTypes.STRING(255), allowNull: false },
			[User_Phone]: { type: DataTypes.STRING(30), allowNull: true },
			[User_Role]: {
				type: DataTypes.ENUM(...allRoles_User),
				allowNull: false,
			},
			[User_DefaultClinicID]: { type: DataTypes.INTEGER, allowNull: true },
			[User_IsActive]: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
		},
		{
			tableName: "users",
			timestamps: true,
			underscored: true,
			createdAt: "created_at",
			updatedAt: "updated_at",
			indexes: [
				{
					name: "users_username_unique",
					unique: true,
					fields: [User_Username],
				},
			],
		},
	);

	const defineRelation = (models) => {
		model.belongsTo(models[mdlClinic], {
			foreignKey: {
				name: User_DefaultClinicID,
				allowNull: true,
			},
			onUpdate: "CASCADE",
			onDelete: "SET NULL",
			as: "defaultClinic",
		});
	};

	return [mdlUser, model, defineRelation];
};

export default defineUser;
