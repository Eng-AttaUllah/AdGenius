"""add authentication, sessions and email tokens

Revision ID: a1f3c9d2e4b5
Revises: 7d3fcd2b6b8a
Create Date: 2026-12-21 09:00:00.000000

Additive migration: existing users/projects/assets are preserved.
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1f3c9d2e4b5'
down_revision: Union[str, None] = '7d3fcd2b6b8a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('google_id', sa.String(length=255), nullable=True))
        batch_op.add_column(
            sa.Column(
                'auth_provider',
                sa.String(length=30),
                server_default='email',
                nullable=False,
            )
        )
        batch_op.add_column(
            sa.Column(
                'is_verified',
                sa.Boolean(),
                server_default=sa.text('(false)'),
                nullable=False,
            )
        )
        batch_op.create_index('ix_users_google_id', ['google_id'], unique=True)

    with op.batch_alter_table('uploaded_assets', schema=None) as batch_op:
        batch_op.add_column(sa.Column('owner_id', sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            'fk_uploaded_assets_owner_id_users',
            'users',
            ['owner_id'],
            ['id'],
            ondelete='CASCADE',
        )
        batch_op.create_index('ix_uploaded_assets_owner_id', ['owner_id'], unique=False)

    op.create_table(
        'auth_sessions',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column(
            'remember_me',
            sa.Boolean(),
            server_default=sa.text('(false)'),
            nullable=False,
        ),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('auth_sessions', schema=None) as batch_op:
        batch_op.create_index('ix_auth_sessions_user_id', ['user_id'], unique=False)
        batch_op.create_index(
            'ix_auth_sessions_token_hash', ['token_hash'], unique=True
        )
        batch_op.create_index('ix_auth_sessions_expires_at', ['expires_at'], unique=False)

    op.create_table(
        'auth_tokens',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('token_type', sa.String(length=30), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('consumed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('auth_tokens', schema=None) as batch_op:
        batch_op.create_index('ix_auth_tokens_user_id', ['user_id'], unique=False)
        batch_op.create_index('ix_auth_tokens_token_hash', ['token_hash'], unique=True)
        batch_op.create_index('ix_auth_tokens_token_type', ['token_type'], unique=False)
        batch_op.create_index('ix_auth_tokens_expires_at', ['expires_at'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('auth_tokens', schema=None) as batch_op:
        batch_op.drop_index('ix_auth_tokens_expires_at')
        batch_op.drop_index('ix_auth_tokens_token_type')
        batch_op.drop_index('ix_auth_tokens_token_hash')
        batch_op.drop_index('ix_auth_tokens_user_id')
    op.drop_table('auth_tokens')

    with op.batch_alter_table('auth_sessions', schema=None) as batch_op:
        batch_op.drop_index('ix_auth_sessions_expires_at')
        batch_op.drop_index('ix_auth_sessions_token_hash')
        batch_op.drop_index('ix_auth_sessions_user_id')
    op.drop_table('auth_sessions')

    with op.batch_alter_table('uploaded_assets', schema=None) as batch_op:
        batch_op.drop_index('ix_uploaded_assets_owner_id')
        batch_op.drop_constraint('fk_uploaded_assets_owner_id_users', type_='foreignkey')
        batch_op.drop_column('owner_id')

    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_index('ix_users_google_id')
        batch_op.drop_column('is_verified')
        batch_op.drop_column('auth_provider')
        batch_op.drop_column('google_id')
